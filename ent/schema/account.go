package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/field"
)

type Account struct{ ent.Schema }

func (Account) Fields() []ent.Field {
	return []ent.Field{field.String("email").Unique(), field.String("password").Sensitive(), field.String("role")}
}
