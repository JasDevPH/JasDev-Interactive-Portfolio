// Package primes implements the polyglot benchmark: the same sieve of Eratosthenes as the
// gateway (TypeScript) and catalog (Python) services.
package primes

// MaxN is the largest n accepted by GET /bench/primes (shared contract).
const MaxN = 200_000

// Count returns the number of primes <= n.
func Count(n int) int {
	if n < 2 {
		return 0
	}
	composite := make([]bool, n+1)
	count := 0
	for i := 2; i <= n; i++ {
		if composite[i] {
			continue
		}
		count++
		for j := i * i; j <= n; j += i {
			composite[j] = true
		}
	}
	return count
}
