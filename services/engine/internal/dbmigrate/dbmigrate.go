// Package dbmigrate applies the embedded SQL migrations with golang-migrate.
//
// Migrations run as the migrator role (DDL). The migration history lives in its own
// `engine_meta` schema, which the runtime app role cannot even see, so the app can never
// tamper with it (same pattern as the gateway's drizzle schema).
package dbmigrate

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"

	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/pgx/v5" // registers the pgx5:// driver
	"github.com/golang-migrate/migrate/v4/source/iofs"
	"github.com/jackc/pgx/v5"

	"jasdev/engine/migrations"
)

const metaSchema = "engine_meta"

// Up applies all pending migrations. It is idempotent.
func Up(ctx context.Context, migratorURL string) error {
	conn, err := pgx.Connect(ctx, migratorURL)
	if err != nil {
		return fmt.Errorf("connect: %w", err)
	}
	_, err = conn.Exec(ctx, "CREATE SCHEMA IF NOT EXISTS "+metaSchema)
	_ = conn.Close(ctx)
	if err != nil {
		return fmt.Errorf("create %s schema: %w", metaSchema, err)
	}

	driverURL, err := toDriverURL(migratorURL)
	if err != nil {
		return err
	}
	src, err := iofs.New(migrations.FS, ".")
	if err != nil {
		return fmt.Errorf("load migrations: %w", err)
	}
	m, err := migrate.NewWithSourceInstance("iofs", src, driverURL)
	if err != nil {
		return fmt.Errorf("init migrate: %w", err)
	}
	defer func() { _, _ = m.Close() }()

	if err := m.Up(); err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return fmt.Errorf("migrate up: %w", err)
	}
	return nil
}

// toDriverURL converts postgres:// to golang-migrate's pgx5:// and points the history table
// at engine_meta.schema_migrations.
func toDriverURL(raw string) (string, error) {
	u, err := url.Parse(raw)
	if err != nil {
		return "", errors.New("MIGRATOR_DATABASE_URL: not a valid URL")
	}
	if u.Scheme != "postgres" && u.Scheme != "postgresql" {
		return "", errors.New("MIGRATOR_DATABASE_URL: must be a postgres:// URL")
	}
	u.Scheme = "pgx5"
	q := u.Query()
	q.Set("x-migrations-table", fmt.Sprintf(`"%s"."schema_migrations"`, metaSchema))
	q.Set("x-migrations-table-quoted", "1")
	u.RawQuery = strings.ReplaceAll(q.Encode(), "+", "%20")
	return u.String(), nil
}
