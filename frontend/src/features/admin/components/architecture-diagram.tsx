import "server-only";

const agents = [
  {
    x: 150,
    title: "SQL Agent",
    description: "Authorized database queries",
    storage: "PostgreSQL",
  },
  {
    x: 450,
    title: "Document Agent",
    description: "Dense and sparse retrieval",
    storage: "ChromaDB / BM25",
  },
  {
    x: 750,
    title: "Analytics Agent",
    description: "Deterministic computations",
    storage: "Pandas / DataFrames",
  },
];

export function ArchitectureDiagram() {
  return (
    <section
      aria-labelledby="architecture-diagram-title"
      className="editorial-card min-w-0 p-5"
    >

      <div className="mb-4">

        <h2
          id="architecture-diagram-title"
          className="font-heading text-base font-semibold"
        >
          System execution architecture
        </h2>

        <p className="mt-1 text-xs text-muted-foreground">
          Conceptual request flow and data boundaries
        </p>

      </div>

      <div className="overflow-x-auto">

        <svg
          viewBox="0 0 900 430"
          role="img"
          aria-label="Conceptual system architecture showing authenticated requests, workflow routing, specialized agents and response synthesis"
          className="mx-auto h-auto w-full min-w-[600px] max-w-5xl"
          fill="none"
        >

          <g
            stroke="var(--analyst-periwinkle)"
            strokeWidth="2"
          >

            <path d="M450 60 V85" />
            <path d="M450 140 V165" />

            {agents.map((agent) => (
              <g key={agent.title}>

                <path
                  d={`M450 220 V240 H${agent.x} V265`}
                />

                <path
                  d={`M${agent.x} 320 V345 H450 V365`}
                />

              </g>
            ))}

          </g>

          <rect
            x="290"
            y="5"
            width="320"
            height="55"
            rx="12"
            fill="var(--analyst-lilac)"
          />

          <text
            x="450"
            y="27"
            textAnchor="middle"
            fill="var(--analyst-indigo)"
            fontSize="15"
            fontWeight="600"
          >
            Next.js application
          </text>

          <text
            x="450"
            y="44"
            textAnchor="middle"
            fill="var(--muted-foreground)"
            fontSize="11"
          >
            Authenticated business workspace
          </text>

          <rect
            x="290"
            y="85"
            width="320"
            height="55"
            rx="12"
            fill="var(--analyst-lilac)"
          />

          <text
            x="450"
            y="107"
            textAnchor="middle"
            fill="var(--analyst-indigo)"
            fontSize="15"
            fontWeight="600"
          >
            FastAPI security boundary
          </text>

          <text
            x="450"
            y="124"
            textAnchor="middle"
            fill="var(--muted-foreground)"
            fontSize="11"
          >
            JWT / RBAC / Resource authorization
          </text>

          <rect
            x="290"
            y="165"
            width="320"
            height="55"
            rx="12"
            fill="var(--analyst-indigo)"
          />

          <text
            x="450"
            y="187"
            textAnchor="middle"
            fill="white"
            fontSize="15"
            fontWeight="600"
          >
            LangGraph orchestration
          </text>

          <text
            x="450"
            y="204"
            textAnchor="middle"
            fill="#e0e7ff"
            fontSize="11"
          >
            Planner and configured workflow
          </text>

          {agents.map((agent) => (
            <g key={agent.title}>

              <rect
                x={agent.x - 130}
                y="265"
                width="260"
                height="55"
                rx="12"
                fill="var(--analyst-lilac)"
                stroke="var(--analyst-periwinkle)"
              />

              <text
                x={agent.x}
                y="282"
                textAnchor="middle"
                fill="var(--analyst-indigo)"
                fontSize="13"
                fontWeight="600"
              >
                {agent.title}
              </text>

              <text
                x={agent.x}
                y="297"
                textAnchor="middle"
                fill="var(--muted-foreground)"
                fontSize="10"
              >
                {agent.description}
              </text>

              <text
                x={agent.x}
                y="310"
                textAnchor="middle"
                fill="var(--muted-foreground)"
                fontSize="10"
              >
                {agent.storage}
              </text>

            </g>
          ))}

          <rect
            x="290"
            y="365"
            width="320"
            height="55"
            rx="12"
            fill="var(--analyst-graphite)"
          />

          <text
            x="450"
            y="387"
            textAnchor="middle"
            fill="white"
            fontSize="15"
            fontWeight="600"
          >
            Response synthesis
          </text>

          <text
            x="450"
            y="404"
            textAnchor="middle"
            fill="#c7d2fe"
            fontSize="11"
          >
            Business insights and recommendations
          </text>

        </svg>

      </div>

      <p className="mt-4 text-center text-[11px] leading-5 text-muted-foreground">
        Conceptual architecture only. Actual routing
        depends on the request, authorized resources
        and active workflow configuration.
      </p>

    </section>
  );
}