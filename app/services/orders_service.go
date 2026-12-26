package services

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	entsql "entgo.io/ent/dialect/sql"
	"errors"
	"fmt"
	"github.com/redis/go-redis/v9"
	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/ent"
	"github.com/tyharg/kiln-storefront/ent/product"
	"github.com/tyharg/kiln-storefront/ent/purchase"
	"log/slog"
	"strconv"
	"strings"
	"time"
)

type Orders struct {
	App *kiln.App
	DB  *ent.Client
}
type Line struct {
	Product  Piece `json:"product"`
	Quantity int   `json:"quantity"`
}
type Cart struct {
	Lines []Line `json:"lines"`
	Total int    `json:"total"`
	Key   string `json:"key"`
}
type Change struct {
	ID       int `json:"id" validate:"min=1"`
	Quantity int `json:"quantity" validate:"min=0,max=25"`
}
type Checkout struct {
	Key string `json:"key" validate:"required,max=64"`
}
type Receipt struct {
	ID        int      `json:"id"`
	Total     int      `json:"total"`
	Confirmed bool     `json:"confirmed"`
	Date      string   `json:"date"`
	Items     []string `json:"items"`
}

func (s *Orders) History(ctx context.Context, user string) ([]Receipt, error) {
	rows, e := s.DB.Purchase.Query().Where(purchase.Owner(user)).WithItems().Order(ent.Desc(purchase.FieldID)).All(ctx)
	out := []Receipt{}
	for _, p := range rows {
		r := Receipt{p.ID, p.Total, p.Confirmed, p.Created.Format("Jan 2, 2006"), []string{}}
		for _, v := range p.Edges.Items {
			r.Items = append(r.Items, strconv.Itoa(v.Quantity)+" × "+v.Name)
		}
		out = append(out, r)
	}
	return out, e
}
func (s *Orders) Bag(ctx context.Context, key string) (Cart, error) {
	return s.readBag(ctx, key, s.DB)
}
func (s *Orders) readBag(ctx context.Context, key string, client *ent.Client) (Cart, error) {
	data, e := s.App.Redis.HGetAll(ctx, "bag:"+key).Result()
	c := Cart{Lines: []Line{}, Key: data["revision"]}
	if e != nil {
		return c, e
	}
	var ids []int
	for k := range data {
		if k != "revision" {
			v, _ := strconv.Atoi(k)
			ids = append(ids, v)
		}
	}
	if len(ids) == 0 {
		return c, nil
	}
	rows, e := client.Product.Query().Where(product.IDIn(ids...)).Order(product.ByID()).All(ctx)
	if e != nil {
		return c, e
	}
	// Bind the review key to the prices actually shown, in stable product order.
	quote := sha256.New()
	for _, p := range rows {
		v, _ := piece(p, nil)
		if !p.Active {
			v.Stock = 0
		}
		q, _ := strconv.Atoi(data[strconv.Itoa(v.ID)])
		if q < 1 || q > 25 {
			return Cart{}, kiln.Fail(409, "Invalid cart quantity")
		}
		fmt.Fprintf(quote, "%d:%d:%d;", v.ID, q, v.Price)
		c.Lines = append(c.Lines, Line{v, q})
		c.Total += q * v.Price
	}
	c.Key += "." + base64.RawURLEncoding.EncodeToString(quote.Sum(nil)[:24])
	return c, nil
}
func (s *Orders) Change(ctx context.Context, key string, in Change) (Cart, error) {
	id := strconv.Itoa(in.ID)
	k := "bag:" + key
	if in.Quantity > 0 {
		ok, e := s.DB.Product.Query().Where(product.ID(in.ID), product.StockGTE(in.Quantity), product.Active(true)).Exist(ctx)
		if e != nil {
			return Cart{}, e
		}
		if !ok {
			return Cart{}, kiln.Fail(409, "Not enough stock")
		}
	}
	_, e := s.App.Redis.TxPipelined(ctx, func(p redis.Pipeliner) error {
		if in.Quantity == 0 {
			p.HDel(ctx, k, id)
		} else {
			p.HSet(ctx, k, id, in.Quantity)
		}
		p.HSet(ctx, k, "revision", rand.Text())
		p.Expire(ctx, k, 7*24*time.Hour)
		return nil
	})
	if e != nil {
		return Cart{}, e
	}
	return s.Bag(ctx, key)
}
func (s *Orders) Place(ctx context.Context, user, key string) (Receipt, error) {
	var result Receipt
	err := kiln.Transaction(ctx, s.App.DB, func(tx *sql.Tx) error {
		if _, e := tx.ExecContext(ctx, "SELECT pg_advisory_xact_lock(hashtext($1))", user); e != nil {
			return e
		}
		e := tx.QueryRowContext(ctx, "SELECT id,total,confirmed FROM purchases WHERE owner=$1 AND request_key=$2", user, key).Scan(&result.ID, &result.Total, &result.Confirmed)
		if e == nil {
			return nil
		}
		if !errors.Is(e, sql.ErrNoRows) {
			return e
		}
		// The transaction owns the connection. The Ent query must borrow it.
		driver := entsql.NewDriver("postgres", entsql.Conn{ExecQuerier: tx})
		bag, e := s.readBag(ctx, user, ent.NewClient(ent.Driver(driver)))
		if e != nil {
			return e
		}
		if bag.Key != key || len(bag.Lines) == 0 {
			return kiln.Fail(409, "Your bag changed. Please review it again.")
		}
		if e = tx.QueryRowContext(ctx, "INSERT INTO purchases(owner,request_key,total,created,confirmed)VALUES($1,$2,$3,now(),false) RETURNING id", user, key, bag.Total).Scan(&result.ID); e != nil {
			return e
		}
		result.Total = bag.Total
		for _, line := range bag.Lines {
			p := line.Product
			r, e := tx.ExecContext(ctx, "UPDATE products SET stock=stock-$1 WHERE id=$2 AND stock>=$1 AND price=$3 AND active", line.Quantity, p.ID, p.Price)
			if e != nil {
				return e
			}
			if n, _ := r.RowsAffected(); n != 1 {
				return kiln.Fail(409, "Stock or price changed. Please refresh.")
			}
			if _, e = tx.ExecContext(ctx, "INSERT INTO items(quantity,price,name,product_id,purchase_id)VALUES($1,$2,$3,$4,$5)", line.Quantity, p.Price, p.Name, p.ID, result.ID); e != nil {
				return e
			}
		}
		return kiln.Emit(ctx, tx, "order.placed", result.ID)
	})
	if err == nil {
		revision, _, _ := strings.Cut(key, ".")
		if e := s.App.Redis.Eval(ctx, `if redis.call("HGET",KEYS[1],"revision")==ARGV[1] then return redis.call("DEL",KEYS[1]) end return 0`, []string{"bag:" + user}, revision).Err(); e != nil {
			slog.Warn("cart cleanup failed", "order", result.ID, "error", e)
		}
	}
	result.Items = []string{}
	return result, err
}

// MergeGuest atomically keeps the larger quantity on overlaps. A new cart
// revision invalidates checkout forms opened before the account signed in.
func (s *Orders) MergeGuest(ctx context.Context, guest, user string) error {
	return s.App.Redis.Eval(ctx, `
 local rows = redis.call("HGETALL", KEYS[1])
 if #rows == 0 then return 0 end
 for i = 1, #rows, 2 do
   local field, value = rows[i], rows[i+1]
   if field ~= "revision" then
     local previous = redis.call("HGET", KEYS[2], field) or "0"
     redis.call("HSET", KEYS[2], field, math.max(tonumber(previous), tonumber(value)))
   end
 end
 redis.call("HSET", KEYS[2], "revision", ARGV[1])
 redis.call("EXPIRE", KEYS[2], 604800)
 return redis.call("DEL", KEYS[1])
 `, []string{"bag:guest:" + guest, "bag:" + user}, rand.Text()).Err()
}
