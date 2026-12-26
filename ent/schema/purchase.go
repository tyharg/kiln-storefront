package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
	"time"
)

type Purchase struct{ ent.Schema }

func (Purchase) Fields() []ent.Field {
	return []ent.Field{field.String("owner"), field.String("request_key"), field.Int("total"), field.Bool("confirmed").Default(false), field.Time("created").Default(time.Now)}
}
func (Purchase) Edges() []ent.Edge { return []ent.Edge{edge.To("items", Item.Type)} }
func (Purchase) Indexes() []ent.Index {
	return []ent.Index{index.Fields("owner", "request_key").Unique()}
}
