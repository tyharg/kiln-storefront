package main

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/app/services"
)

func TestProductPatchAndPriceReview(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("requires isolated PostgreSQL and Redis")
	}
	t.Setenv("DATABASE_URL", url)
	a := app()
	defer a.Close()
	if err := a.Run("migrate"); err != nil {
		t.Fatal(err)
	}
	// A checkout that opens an extra connection will time out here.
	a.DB.SetMaxOpenConns(1)
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	slug := strings.ToLower(rand.Text())
	admin, err := a.Token(ctx, kiln.Identity{ID: slug, Role: "admin"}, time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	defer a.Redis.Del(ctx, "bag:"+slug)
	var id int
	err = a.DB.QueryRowContext(ctx, "INSERT INTO products(name,slug,category,description,price,stock,image,active) VALUES('Test',$1,'Vessels','Test',2000,5,3,true) RETURNING id", slug).Scan(&id)
	if err != nil {
		t.Fatal(err)
	}
	call := func(method, path, body string, status int, out any) {
		t.Helper()
		req := httptest.NewRequest(method, "/api/v1/"+path, strings.NewReader(body)).WithContext(ctx)
		req.Header.Set("Authorization", "Bearer "+admin)
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		a.Handler().ServeHTTP(w, req)
		if w.Code != status {
			t.Fatalf("%s %s status %d: %s", method, path, w.Code, w.Body.String())
		}
		if out != nil {
			if err := json.Unmarshal(w.Body.Bytes(), out); err != nil {
				t.Fatal(err)
			}
		}
	}
	path := fmt.Sprintf("products/%d", id)
	var p services.Piece
	call("PATCH", path, `{"name":"Renamed"}`, 200, &p)
	if p.Name != "Renamed" || p.Stock != 5 || p.Image != 3 || p.Price != 2000 || p.Slug != slug {
		t.Fatal(p)
	}
	call("PATCH", path, `{"image":0}`, 200, &p)
	if p.Image != 0 || p.Stock != 5 {
		t.Fatal(p)
	}
	for _, data := range []string{`{}`, `{"slug":"two words"}`, `{"price":0}`, `{"stock":-1}`, `{"id":-1}`} {
		call("PATCH", path, data, 422, nil)
	}
	call("PATCH", path, `{"stock":null}`, 400, nil)
	call("DELETE", "products/nope", "", 400, nil)
	var cart services.Cart
	call("POST", "cart", fmt.Sprintf(`{"id":%d,"quantity":2}`, id), 201, &cart)
	old := cart.Key
	call("PATCH", path, `{"price":2100}`, 200, nil)
	call("POST", "orders", fmt.Sprintf(`{"key":%q}`, old), 409, nil)
	call("GET", "cart", "", 200, &cart)
	if cart.Total != 4200 || cart.Key == old || len(cart.Key) > 64 {
		t.Fatal(cart)
	}
	var first, second services.Receipt
	order := fmt.Sprintf(`{"key":%q}`, cart.Key)
	call("POST", "orders", order, 201, &first)
	call("POST", "orders", order, 201, &second)
	if first.ID != second.ID || first.Total != 4200 {
		t.Fatal(first, second)
	}
	call("GET", "cart", "", 200, &cart)
	if len(cart.Lines) != 0 {
		t.Fatal("cart not cleared")
	}
	call("GET", "products/"+slug, "", 200, &p)
	if p.Stock != 3 {
		t.Fatal("incorrect inventory", p)
	}
	call("DELETE", path, "", 200, nil)
	call("GET", "products/"+slug, "", 404, nil)
	call("PATCH", path, `{"stock":1}`, 404, nil)
}
