package config

import (
	"strings"
	"testing"
	"time"
)

func env(m map[string]string) func(string) string {
	return func(k string) string { return m[k] }
}

var valid = map[string]string{
	"DATABASE_URL": "postgres://u:p@localhost:5432/db",
	"REDIS_URL":    "redis://:p@localhost:6379",
}

func TestLoadDefaults(t *testing.T) {
	cfg, err := Load(env(valid))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Port != 8080 || cfg.LogLevel != "info" || cfg.StatsCacheTTL != 30*time.Second {
		t.Errorf("unexpected defaults: %+v", cfg)
	}
}

func TestLoadRejectsBadValuesWithoutEchoingThem(t *testing.T) {
	tests := []struct {
		name    string
		env     map[string]string
		wantKey string
	}{
		{"missing db", map[string]string{"REDIS_URL": valid["REDIS_URL"]}, "DATABASE_URL"},
		{"wrong db scheme", map[string]string{"DATABASE_URL": "mysql://root:SuperSecret@db", "REDIS_URL": valid["REDIS_URL"]}, "DATABASE_URL"},
		{"missing redis", map[string]string{"DATABASE_URL": valid["DATABASE_URL"]}, "REDIS_URL"},
		{"bad port", merge(valid, "ENGINE_PORT", "99999"), "ENGINE_PORT"},
		{"bad ttl", merge(valid, "STATS_CACHE_TTL_SECONDS", "abc"), "STATS_CACHE_TTL_SECONDS"},
		{"bad log level", merge(valid, "LOG_LEVEL", "loud"), "LOG_LEVEL"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := Load(env(tc.env))
			if err == nil || !strings.Contains(err.Error(), tc.wantKey) {
				t.Fatalf("err = %v, want mention of %s", err, tc.wantKey)
			}
			if strings.Contains(err.Error(), "SuperSecret") {
				t.Fatal("error leaks a secret value")
			}
		})
	}
}

func TestLogLevelIsCaseInsensitive(t *testing.T) {
	cfg, err := Load(env(merge(valid, "LOG_LEVEL", "INFO")))
	if err != nil || cfg.LogLevel != "info" {
		t.Fatalf("cfg=%+v err=%v", cfg, err)
	}
}

func merge(base map[string]string, k, v string) map[string]string {
	out := map[string]string{k: v}
	for bk, bv := range base {
		if bk != k {
			out[bk] = bv
		}
	}
	return out
}

func TestCORSOrigins(t *testing.T) {
	cfg, err := Load(env(merge(valid, "CORS_ORIGINS", " http://localhost:3000 , https://lab.example.dev/ ")))
	if err != nil {
		t.Fatal(err)
	}
	if len(cfg.CORSOrigins) != 2 || cfg.CORSOrigins[1] != "https://lab.example.dev" {
		t.Errorf("origins = %v", cfg.CORSOrigins)
	}
	if _, err := Load(env(merge(valid, "CORS_ORIGINS", "*"))); err == nil {
		t.Error("wildcard origin accepted")
	}
}
