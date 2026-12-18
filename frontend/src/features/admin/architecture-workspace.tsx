import "server-only";

import {
  Database,
  ShieldCheck,
  Workflow,
} from "lucide-react";

import {
  ArchitectureDiagram,
} from "@/features/admin/components/architecture-diagram";

const systemLayers = [
  {
    title: "Data layer",
    technologies:
      "PostgreSQL, ChromaDB and Pandas",
    description:
      "Authorized relational data, document retrieval and dataset processing.",
    icon: Database,
  },
  {
    title: "Security layer",
    technologies:
      "JWT, RBAC and resource ownership",
    description:
      "Authenticated access, permission enforcement and explicit resource grants.",
    icon: ShieldCheck,
  },
  {
    title: "Intelligence layer",
    technologies:
      "LangChain and LangGraph",
    description:
      "Question routing, specialized analytical agents and business response synthesis.",
    icon: Workflow,
  },
];

export function ArchitectureWorkspace() {
  return (
    <main className="workspace-container flex flex-col gap-4 py-5  ">

      <header className="shrink-0">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <p className="section-eyebrow">
            Administration / System architecture
          </p>

          <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-primary">

            <ShieldCheck className="size-4" />

            Administrator access

          </span>

        </div>

        <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight">
          System intelligence
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          Internal system design, orchestration and
          security boundaries.
        </p>

      </header>

      <div className="min-h-0 flex-1 space-y-4 ">

        <ArchitectureDiagram />

        <section
          aria-label="System layers"
          className="grid gap-3 md:grid-cols-3"
        >

          {systemLayers.map((layer) => (
            <article
              key={layer.title}
              className="editorial-card p-4"
            >

              <div className="flex items-center gap-3">

                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">

                  <layer.icon
                    className="size-5"
                    aria-hidden="true"
                  />

                </div>

                <h2 className="font-heading text-sm font-semibold">
                  {layer.title}
                </h2>

              </div>

              <p className="mt-3 text-xs font-medium text-primary">
                {layer.technologies}
              </p>

              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                {layer.description}
              </p>

            </article>
          ))}

        </section>

      </div>

    </main>
  );
}