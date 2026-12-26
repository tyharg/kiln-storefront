package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
)

type Item struct{ ent.Schema }

func (Item) Fields() []ent.Field {
	return []ent.Field{field.Int("quantity").Positive(), field.Int("price"), field.String("name"), field.Int("purchase_id"), field.Int("product_id")}
}
func (Item) Edges() []ent.Edge {
	return []ent.Edge{edge.From("product", Product.Type).Ref("items").Field("product_id").Unique().Required(), edge.From("purchase", Purchase.Type).Ref("items").Field("purchase_id").Unique().Required()}
}
