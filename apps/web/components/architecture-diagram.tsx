import type { ArchitectureLayer } from '@jasdev/contracts';
import { ArrowDown } from 'lucide-react';

/**
 * Layered architecture diagram (top = user-facing, bottom = data). Rendered as an ordered list
 * so screen readers get the same structure sighted users see.
 */
export function ArchitectureDiagram({ layers }: { layers: ArchitectureLayer[] }) {
  return (
    <ol
      aria-label="Architecture, from user-facing layer to data"
      className="flex flex-col items-stretch"
    >
      {layers.map((layer, i) => (
        <li key={`${layer.layer}-${i}`} className="flex flex-col items-center">
          <div className="w-full rounded-xl border bg-card p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span
                  aria-hidden
                  className="grid size-6 place-items-center rounded-md bg-accent font-mono text-xs text-accent-foreground"
                >
                  {i + 1}
                </span>
                {layer.layer}
              </span>
              <span className="flex flex-wrap gap-1.5">
                {layer.tech.map((t) => (
                  <span
                    key={t}
                    className="rounded-md border bg-background px-2 py-0.5 font-mono text-xs text-muted-foreground"
                  >
                    {t}
                  </span>
                ))}
              </span>
            </div>
          </div>
          {i < layers.length - 1 && (
            <ArrowDown aria-hidden className="my-1.5 size-4 text-primary/70" />
          )}
        </li>
      ))}
    </ol>
  );
}
