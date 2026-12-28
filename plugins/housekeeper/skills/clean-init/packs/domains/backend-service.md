---
id: backend-service
layer: domain
summary: Layering, dependency injection, transactions and error mapping for HTTP and RPC backend services
detect:
  files: ["**/pyproject.toml", "**/requirements*.txt", "**/requirements/*.txt", "**/package.json", "**/go.mod", "**/pom.xml", "**/build.gradle", "**/build.gradle.kts", "**/*.csproj", "**/Cargo.toml", "**/manage.py"]
  contains: [fastapi, flask, django, '"express"', '"fastify"', '"hono"', '"koa"', "@nestjs/core", "spring-boot-starter-web", "io.ktor", "github.com/gin-gonic/gin", "github.com/go-chi/chi", "github.com/labstack/echo", "Microsoft.NET.Sdk.Web", "axum", "actix-web", "rocket ="]
  paths: ["**/routers/**", "**/routes/**", "**/controllers/**", "**/api/**", "**/controller/**", "**/handlers/**", "**/handler/**", "**/endpoints/**"]
---
## Priorities

- **Transport → service → repository.**
  - The transport layer (router, controller, handler) parses input, calls one service function and serialises the result. It holds no business rules and no queries.
  - The service holds business rules and orchestrates repositories and clients.
  - The repository is the only layer that builds queries. It returns domain objects or rows, not HTTP responses.
- **Inject collaborators.** Sessions, settings, HTTP clients and the current user come in through the framework's DI or constructor arguments. Nothing below the transport layer imports a global session or reads the environment.
- **One unit of work per request or command.** The transaction opens and commits (or rolls back) in one place: the service or a unit-of-work wrapper. Repositories never commit. A request that fails halfway leaves no partial writes.
- **Idempotent handlers.** Anything a client, queue or webhook can retry (create, charge, send) takes an idempotency key or a natural unique key, and the DB enforces it. Retrying returns the original result instead of repeating the side effect.
- **Domain errors, mapped at the edge.** Services raise domain exceptions (`InvoiceNotFound`, `Overpayment`). One exception-handler table at the transport edge maps them to status codes. Services never raise HTTP errors.
- **Long-lived clients.** HTTP, DB and cache clients are created once at startup (lifespan or app factory), reused, and closed on shutdown. Every outbound call has a timeout.
- **Structured logging.** Log events with fields (`invoice_id`, `user_id`, `request_id`), not interpolated sentences. Never log secrets, tokens, passwords, full card or bank numbers, or whole request bodies.
- **Config in one typed object.** Load and validate it once at startup, then inject it. Fail fast on missing values.

## Structure

- **Transport:** routers, controllers, handlers, RPC servicers, message consumers. Parses input, calls the application layer, shapes the response.
- **Application/service:** use cases and business rules. Orchestrates persistence and integrations and owns the transaction.
- **Domain:** entities, value objects and domain errors. Plain code with no framework or I/O imports.
- **Persistence:** repositories, ORM models, queries and migrations. The only code that talks to the database.
- **Integrations:** clients for other services, queues and third-party providers. Each wraps one external system behind the project's own types.
- **Jobs:** scheduled tasks, workers and queue handlers. A job is another kind of transport: it calls the same application functions.

Dependencies point inward. Transport and jobs call the application layer, which calls domain, persistence and integrations. Domain imports none of them; persistence and integrations never call back up.

Finding them:
- Start at the entry point (app factory, `main`, `Program.cs`) and follow one request from transport to the database.
- Folder names vary (`api/`, `routes/`, `handlers/`, `services/`, `usecases/`, `repositories/`, `dal/`, `workers/`). Some projects group by feature, each feature folder holding its own layers.

The code wins: if the project is organised differently, describe what it does. Lint and test rules that hold transport to this are in Enforcing the structure, below.

## Enforcing the structure

One rule keeps transport out of persistence; existing violations go in the tool's own baseline. Python (fastapi, flask, django) and Spring (spring-boot) packs carry their own rule.

**C#: ArchUnitNET** (`TngTech.ArchUnitNET.xUnitV3`), in an xUnit test class run by the csharp pack's `dotnet-test` hook. `FreezingArchRule` writes existing violations to `FrozenRules.json` on the first run; commit it, because a missing store accepts everything.

```csharp
static readonly Architecture Arch = new ArchLoader().LoadAssemblies(typeof(Program).Assembly).Build();
static readonly IObjectProvider<IType> Transport = Types().That().HaveNameEndingWith("Controller")
    .Or().HaveNameEndingWith("Endpoints").Or().ResideInNamespaceMatching(@"\.(Controllers|Endpoints)(\.|$)").As("transport");
static readonly IObjectProvider<IType> Persistence = Types(includeReferenced: true).That()
    .ResideInNamespaceOrBelow("Microsoft.EntityFrameworkCore").Or().ResideInNamespaceOrBelow("Dapper")
    .Or().ResideInNamespaceOrBelow("System.Data") // add your driver's root namespace
    .Or().ResideInNamespaceMatching(@"\.(Data|Persistence|Repositories)(\.|$)")
    .Or().HaveNameMatching(@"(DbContext|Repository)(`\d+)?$")
    .Or().AreAssignableTo(Types(true).That().HaveFullName("Microsoft.EntityFrameworkCore.DbContext")).As("persistence");

[Fact] public void Transport_does_not_touch_persistence() => FreezingArchRule.Freeze(
    Types().That().Are(Transport).Should().NotDependOnAny(Persistence),
    "../../../ArchUnitNET/Storage/FrozenRules.json").Check(Arch);
```

- `includeReferenced: true` is required, or NuGet types (`SqlConnection`, `NpgsqlDataSource`) pass silently. `ResideInNamespaceMatching` is an unanchored regex: keep the `\.(...)(\.|$)` form. To accept one type, add its full name to the store's `Violations` in the same PR, and review the store diff.
- Keep `Program.cs` to wiring: a minimal-API lambda there belongs to `Program`, which no rule covers.

**JVM without Spring: ArchUnit**, in the java pack's `ArchitectureTest` class and `archunit` hook, next to its core rule. `..persistence..` also matches `jakarta.persistence` (`EntityManager`). `..mapper..` is for MyBatis mappers: if it holds MapStruct DTO mappers, which transport may use, remove it and rely on `org.apache.ibatis..`.

```java
static final String[] TRANSPORT = {"..web..", "..controller..", "..rest.."};
static final String[] PERSISTENCE = {"..repository..", "..persistence..", "org.hibernate..", "java.sql..", "javax.sql..",
    "org.jooq..", "org.jdbi..", "org.mybatis..", "org.apache.ibatis..", "..mapper..", "org.springframework.jdbc.."};
@ArchTest static final ArchRule transport_does_not_touch_persistence = FreezingArchRule.freeze(
    noClasses().that().resideInAnyPackage(TRANSPORT).should().dependOnClassesThat().resideInAnyPackage(PERSISTENCE)
        .because("transport calls services; only repositories touch persistence"));
```

**Go: depguard**, in the go pack's `.golangci.yml` (add `depguard` to `linters.enable`). Its `golangci-lint` hook reports only new issues. Entries are string prefixes: use the `pkg$`/`pkg/` pair for the project's own packages. A file matched by several rules must pass all of them, so keep each directory in one rule. Globs match absolute paths, so start each with `**/`.

```yaml
linters:
  settings:
    depguard:
      rules:
        transport: # the only rule whose files cover handler packages
          list-mode: lax
          files: ["**/internal/handler/**", "**/internal/handlers/**", "**/internal/grpc/**", "!$test"]
          deny:
            - { pkg: "database/sql", desc: &p "transport calls services; only stores reach persistence" }
            - { pkg: "github.com/jackc/pgx", desc: *p }
            - { pkg: "github.com/lib/pq", desc: *p }
            - { pkg: "github.com/go-sql-driver/mysql", desc: *p }
            - { pkg: "github.com/jmoiron/sqlx", desc: *p }
            - { pkg: "gorm.io/", desc: *p }
            - { pkg: "entgo.io/", desc: *p }
            - { pkg: "go.mongodb.org/mongo-driver", desc: *p }   # add the project's other drivers
            - { pkg: "example.com/app/internal/store$", desc: *p }
            - { pkg: "example.com/app/internal/store/", desc: *p }
```

**TypeScript: `no-restricted-imports`**, one more object in the typescript pack's ESLint config. Framework packs add to `TRANSPORT_FORBIDDEN` and `files` rather than adding an object: options don't merge, so a second object for the same files replaces this one. Existing violations go in `eslint-suppressions.json`.

```js
const TRANSPORT_FORBIDDEN = [
  "**/repositories/**", "**/*.repository", "**/*.repository.js", "**/*.repository.ts",
  "**/db", "**/db.js", "**/db.ts", "**/prisma", "**/prisma.js", "**/prisma.ts", "**/lib/prisma*",
  "@prisma/client", "@prisma/client/*", "**/generated/prisma/**", "pg", "mysql2", "mongoose", "typeorm", "knex",
];
{ files: ["src/routes/**", "src/controllers/**", "src/**/*.controller.{ts,js}"],
  rules: { "no-restricted-imports": ["error", { patterns: [{ group: TRANSPORT_FORBIDDEN, allowTypeImports: true,
    message: "Transport calls services; only repositories touch persistence." }] }] } },
```

- Specifiers may end in `.js`, `.ts` or nothing, so each pattern lists all three. `allowTypeImports` lets transport import a generated type; the runtime client stays out.

## Relax

- **Thin CRUD may skip the service layer.** When a handler only delegates to one repository call, with no rules, no cross-entity writes and no side effects, it may call that repository function directly. The handler still never calls the session, the ORM's query API or SQL itself: a query written inline in a handler is placement debt, not thin CRUD. Record this in the component doc so reviewers don't flag it, and add the service when the first rule shows up.
- **Services may own data access** when the project has no repository layer and its services consistently query the ORM. Keep the queries in the service (never in transport), and don't add a repository module for one feature: a single repository next to services that don't use one is less consistent, not cleaner. Introduce the layer project-wide, through `clean-audit`, if it's wanted.
- **No ports and adapters for a single database.** The repository *is* the abstraction. Don't add a `Repository` interface plus `SqlRepository` implementation, or a hexagonal `ports/` tree, unless there are really two backends.
- **No generic `BaseRepository[T]`** with ten methods when each repository needs two. Write the queries the service calls.
- **No CQRS, event bus or mediator** in a service with one database and one deployable.
- **Internal helpers** called only by validated code don't re-validate their inputs.

## LLM anti-patterns

- **Business logic and SQL in handlers.** The route function fetches rows, checks balances, computes totals, writes and commits. Every rule becomes untestable without HTTP, and the next endpoint copies it.

  ```python
  # Before: everything in the route
  @router.post("/invoices/{id}/pay")
  def pay(id: int, amount: float):
      row = session.execute(text(f"SELECT ... WHERE id = {id}")).fetchone()
      if row is None: raise HTTPException(404)
      ...
      session.commit()

  # After: the route is transport only
  @router.post("/invoices/{invoice_id}/payments", response_model=PaymentRead)
  def pay(invoice_id: int, body: PaymentCreate, billing: BillingDep, user: CurrentUser) -> PaymentRead:
      return billing.pay(invoice_id, body, actor=user)  # body carries amount, currency, idempotency_key
  ```

- **A new client per call.** `httpx.Client()`, `create_engine()` or `boto3.client()` inside a function body throws away connection pooling. They also leak sockets under load.
- **Catch-all swallowing.** `except Exception: log; return {"ok": False}` (or a 200) hides bugs and breaks transactions. Catch the specific error you can handle. Let the rest reach the global handler, which logs it and returns 500.
- **Scattered `os.environ` / `os.getenv`.** Config reads with ad-hoc defaults inside services and repositories. Missing values surface at 3 a.m. instead of at startup, and tests can't override them.
- **Commit-per-repository-call.** Each `repo.save()` commits, so a multi-step operation can't roll back.
- **Returning ORM rows or dicts straight from handlers.** This leaks internal columns and couples the API contract to the table layout. Return explicit response schemas.
- **Retry loops with no idempotency.** The model wraps a charge or an email send in `for attempt in range(3)`.
- **Validation duplicated in every layer** instead of once at the boundary, plus invariants enforced in the DB.
