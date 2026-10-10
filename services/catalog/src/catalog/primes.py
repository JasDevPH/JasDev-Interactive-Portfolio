"""Polyglot benchmark: same sieve of Eratosthenes as the gateway (TS) and engine (Go)."""


def count_primes(n: int) -> int:
    if n < 2:
        return 0
    composite = bytearray(n + 1)
    count = 0
    for i in range(2, n + 1):
        if composite[i]:
            continue
        count += 1
        for j in range(i * i, n + 1, i):
            composite[j] = 1
    return count
