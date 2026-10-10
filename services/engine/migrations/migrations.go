// Package migrations embeds the SQL migrations applied by `engine migrate`.
package migrations

import "embed"

// FS holds NNNN_name.up.sql / NNNN_name.down.sql files (golang-migrate naming).
//
//go:embed *.sql
var FS embed.FS
