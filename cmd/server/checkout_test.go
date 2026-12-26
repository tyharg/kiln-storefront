package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/app/services"
	"net/http"
	"net/http/httptest"
	"os"
	"sync"
	"testing"
	"time"
)

func TestLastPiece(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("supply an isolated TEST_DATABASE_URL")
	}
	t.Setenv("DATABASE_URL", url)
	a := app()
	defer a.Close()
	if e := a.Run("migrate"); e != nil {
		t.Fatal(e)
	}
	ctx := context.Background()
	slug := rand.Text()
	var id int
	err := a.DB.QueryRow(`INSERT INTO products(name,slug,category,description,price,stock,image,active) VALUES('Test',$1,'Vessels','Test',2000,1,3,true) RETURNING id`, slug).Scan(&id)
	if err != nil {
		t.Fatal(err)
	}
	handler := a.Handler()
	post := func(path, token string, input any) *httptest.ResponseRecorder {
		body, _ := json.Marshal(input)
		r := httptest.NewRequest(http.MethodPost, "/api/v1/"+path, bytes.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Authorization", "Bearer "+token)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w
	}
	if w := post("orders", "", services.Checkout{}); w.Code != 401 {
		t.Fatal(w.Code)
	}
	var tokens, keys [2]string
	for i := range 2 {
		u := kiln.Identity{ID: fmt.Sprintf("%s-%d", slug, i), Role: "buyer"}
		token, err := a.Token(ctx, u, time.Minute)
		if err != nil {
			t.Fatal(err)
		}
		defer a.Redis.Del(ctx, "bag:"+u.ID)
		if w := post("products", token, services.Piece{}); w.Code != 403 {
			t.Fatal(w.Code)
		}
		w := post("cart", token, services.Change{ID: id, Quantity: 1})
		var cart services.Cart
		if w.Code != 201 || json.Unmarshal(w.Body.Bytes(), &cart) != nil || cart.Total != 2000 {
			t.Fatal(w.Body.String())
		}
		tokens[i] = token
		keys[i] = cart.Key
	}
	var wg sync.WaitGroup
	var results [2]*httptest.ResponseRecorder
	for i := range 2 {
		wg.Add(1)
		go func() { defer wg.Done(); results[i] = post("orders", tokens[i], services.Checkout{Key: keys[i]}) }()
	}
	wg.Wait()
	winner := 0
	if results[0].Code == 409 {
		winner = 1
	}
	if results[winner].Code != 201 || results[1-winner].Code != 409 {
		t.Fatal(results[0].Body.String(), results[1].Body.String())
	}
	w := post("orders", tokens[winner], services.Checkout{Key: keys[winner]})
	var one, two services.Receipt
	if w.Code != 201 || json.Unmarshal(w.Body.Bytes(), &two) != nil || json.Unmarshal(results[winner].Body.Bytes(), &one) != nil || one.ID != two.ID {
		t.Fatal("replay failed", w.Body.String())
	}
	var stock, count int
	if e := a.DB.QueryRow("SELECT stock,(SELECT count(*) FROM items WHERE product_id=$1) FROM products WHERE id=$1", id).Scan(&stock, &count); e != nil || stock != 0 || count != 1 {
		t.Fatal(e, stock, count)
	}
}
