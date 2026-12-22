---
id: csharp
layer: technology
kind: language
versions: ">=8 <12"
upstream: endoflife:dotnet
checked: 2026-12-20
applies: ["**/*.cs"]
summary: Nullable reference types, async all the way, disposal, records for DTOs and primary constructors for current C#/.NET, with Roslyn analyzers failing the build and a dotnet test hook
detect:
  files: ["**/*.csproj", "**/*.sln", "**/*.slnx"]
---
## Idioms

- **Write to the project's language version.** Read `TargetFramework` (and `LangVersion`, if set) in the `.csproj` or `Directory.Build.props` first. Each TFM sets a default C# version; don't raise `LangVersion` beyond it:

  | TFM | C# | Final features worth using |
  |---|---|---|
  | net8.0 | 12 | primary constructors on classes, collection expressions (`[]`, `[..a, ..b]`), `required` members (11) |
  | net9.0 | 13 | `params` collections, `System.Threading.Lock` |
  | net10.0 (LTS) | 14 | `field` in property accessors, extension members (`extension(T x) { ... }` blocks), `x?.Prop = v` |
  | net11.0 | 15 | `union` types, `closed` class hierarchies (exhaustive `switch` with no default arm), `with(...)` in collection expressions, labeled `break`/`continue` |

  Only the memory-safety rules in C# 15 need `<LangVersion>preview</LangVersion>`; keep preview out unless the build already sets it. .NET 8 and 9 left support in November 2026, so new code targets net10.0 or net11.0.
- **Nullable reference types are on** (`<Nullable>enable</Nullable>`, the template default). `string?` means "may be null", and the compiler holds you to it. Check arguments with `ArgumentNullException.ThrowIfNull(x)` and `ArgumentException.ThrowIfNullOrEmpty(s)`. Non-null DTO properties are `required` (or positional record parameters), not `= null!`.
- **Async all the way down.** I/O methods return `Task`/`Task<T>` (`ValueTask` only on measured hot paths), take a `CancellationToken ct` as the last parameter and pass it to every call that accepts one. Await each `ValueTask` exactly once. `ConfigureAwait(false)` belongs in libraries, not in ASP.NET Core app code, which has no `SynchronizationContext`.
- **Disposal:** `using var x = ...;` or `await using` for anything you create that is `IDisposable`/`IAsyncDisposable`. Never dispose what DI injected; the container owns it. Implement the full `Dispose(bool)` pattern plus a finalizer only for unmanaged handles. Otherwise, a `sealed` class with a plain `Dispose()` is enough.
- **Records for data:** request/response DTOs, messages, value objects. `public sealed record CreateInvoice(string CustomerId, decimal Amount);` gives value equality, `with` copies and deconstruction. Use a `readonly record struct` for small, hot value types. Records aren't EF entities (see the ef-core pack).
- **Primary constructors (C# 12) for DI services:** `public sealed class BillingService(IInvoiceRepository invoices, TimeProvider clock)`.
  - The parameters are captured, not `readonly` fields. Nothing stops `invoices = null;` in a method. If that matters, assign them once: `private readonly IInvoiceRepository _invoices = invoices;`.
  - Then never use the parameter itself again. That stores it twice (warning CS9124).
  - CS9113 flags a parameter that is never read; delete it rather than suppress the warning.
- **Closed sets of cases:** on C# 15, a `union` or a `closed` record hierarchy, with a `switch` expression that has no `_` arm, so a new case breaks the build. Before 15, use records with a private-constructor base and accept the default arm.
- **Time and randomness are dependencies.** Inject `TimeProvider` (.NET 8+) and call `GetUtcNow()`. Tests use `FakeTimeProvider`. Use `DateTimeOffset` or UTC `DateTime` for timestamps, `DateOnly` for calendar dates, and `decimal` for money.
- **Exceptions:** rethrow with `throw;` (`throw ex;` resets the stack), wrap with the inner exception, and catch specific types where you can act.

## LLM anti-patterns

- **Sync over async:** `.Result`, `.Wait()` or `.GetAwaiter().GetResult()` on a `Task` in request or library code. In ASP.NET Core it starves the thread pool under load; with a `SynchronizationContext` (WPF, WinForms, old ASP.NET) it deadlocks. `Task.Run(() => SyncIo())` in an async method to "make it async" is the same waste.
- **`async void`** anywhere except UI event handlers. Exceptions escape to the process and callers can't await it. Return `Task`. A fire-and-forget `_ = DoAsync();` in a web app needs a hosted service or a queue instead.
- **Dropped `CancellationToken`:** accepting `ct` and then calling `SaveChangesAsync()`, `GetAsync(url)` or `Task.Delay(ms)` without it (CA2016).
- **Nullable warnings silenced instead of fixed:**
  - `!` sprinkled to quiet the compiler;
  - `#nullable disable` at the top of a file;
  - `= null!` on every DTO property instead of `required`;
  - `if (x == null) throw new ArgumentNullException("x")` with the name as a string.
- **`IDisposable` mistakes:**
  - `new HttpClient()` per call (see the aspnet-core pack);
  - a `Stream`, `SqlConnection` or `CancellationTokenSource` created without `using`;
  - `Dispose()` on an injected service;
  - a finalizer on a class that holds only managed objects.
- **Hand-written DTO classes** with `{ get; set; }` on everything, plus `Equals`/`GetHashCode` overrides, where a record would do. Also mutable DTOs shared between request and domain code.
- **Primary-constructor misuse:** capturing a parameter *and* copying it to a field (CS9124), or using primary constructors on types with validation-heavy or overloaded construction.
- **Pre-C# 12 noise on new TFMs:** `new List<string>()` and `Array.Empty<T>()` where `[]` fits, block-scoped namespaces in a file-scoped codebase, `DateTime.Now`, `Newtonsoft.Json` added to a project that uses `System.Text.Json`.
- **Comparing culture-sensitive lowercased strings:** `a.ToLower() == b.ToLower()`. Use `string.Equals(a, b, StringComparison.OrdinalIgnoreCase)`.

## When not to

- Use older idioms on older TFMs. A net8.0 project has no `field` keyword, extension blocks or unions. Multi-targeted libraries (`netstandard2.0;net8.0`) write to the lowest target.
- `ConfigureAwait(false)` is right in reusable libraries. `.GetAwaiter().GetResult()` is acceptable in `Main` of a tool with no async entry point, or in a test helper that can't be async.
- Keep a class with an explicit constructor when it validates arguments, has several constructors or needs `readonly` fields; primary constructors save nothing there.
- `!` is fine after a check the compiler can't see (for example after `TryGetValue` on a custom API without `[NotNullWhen]`). Add the attribute when you own the API.
- Libraries, CLIs and workers with no transport layer skip the domain pack's layering test.

## Checks

Roslyn analyzers run in the compiler, so the check is a build with warnings as errors. Tests (including any architecture tests) get a second `repo: local` hook:

```yaml
# .pre-commit-config.yaml
repos:
  - repo: local
    hooks:
      - id: dotnet-build
        name: dotnet build (analyzers)
        entry: dotnet build -warnaserror
        language: system
        pass_filenames: false
        types: [c#]
      - id: dotnet-test
        name: dotnet test
        entry: dotnet test --project tests/MyApp.ArchTests   # or the whole suite, if it is fast
        language: system
        pass_filenames: false
        types: [c#]
```

**Existing violations:** severities in `.editorconfig` are the native baseline. A rule with a backlog goes to `suggestion` (shown in the IDE, not failing the build) with a comment giving the count, plus a gap in `docs/architecture/gaps.md`; set it back to `warning` when the backlog is fixed. Compiler warnings such as nullable `CS8602` take the same `dotnet_diagnostic.<id>.severity` setting.

Compiler warnings (nullable `CS86xx`, `CS9113`, `CS9124`), the SDK's `CA` rules, ASP.NET Core `ASP` rules, EF Core `EF1002` and any analyzer package all fail this build. `Microsoft.VisualStudio.Threading.Analyzers` adds the async rules (`VSTHRD100` async void, `VSTHRD002` sync blocking, `VSTHRD103` sync call in an async method).

```xml
<!-- Directory.Build.props -->
<Project>
  <PropertyGroup>
    <Nullable>enable</Nullable>
    <AnalysisLevel>latest-recommended</AnalysisLevel>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.VisualStudio.Threading.Analyzers" Version="18.13.4" PrivateAssets="all" />
  </ItemGroup>
</Project>
```

- Tune severities in `.editorconfig` (`dotnet_diagnostic.CA2016.severity = warning`). Set the threading package's `JoinableTaskFactory` rules to `none` in apps that don't use it, and set `VSTHRD200` (the `Async` suffix) to match the project's naming.
- `tests/MyApp.ArchTests` is a placeholder: point `--project` at the test project (the MTP form of `dotnet test`). xunit.v3 on the .NET 10+ SDK runs on Microsoft.Testing.Platform: `dotnet test` needs `{ "test": { "runner": "Microsoft.Testing.Platform" } }` in `global.json`, and the test project needs `<OutputType>Exe</OutputType>`.
- To enforce component boundaries with lint, see the domain pack's Structure section, and its Enforcing the structure section where it has one.
