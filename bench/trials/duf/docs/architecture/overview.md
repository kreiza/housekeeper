# duf: architecture overview

duf is a command-line tool that lists mounted filesystems and their disk usage as a coloured table or JSON, a friendlier `df`. It runs as a single short-lived binary on Linux, macOS, FreeBSD, OpenBSD and Windows.

## Components

| Component | Path | What it does | Doc |
|---|---|---|---|
| `duf` | `./` (flat `package main`) | Parses flags, reads the mount table, filters and renders it | [duf.md](duf.md) |

## Main data flow

1. `main()` parses flags with pflag (`main.go`).
2. `mounts()` reads the OS mount table into `[]Mount` (`mounts_<os>.go`).
3. `--json` encodes the mounts and exits (`renderJSON` in `main.go`).
4. Otherwise `main()` validates theme, style, columns, sort, filters and thresholds.
5. `renderTables` groups the mounts by device type and applies filters (`groups.go`).
6. `printTable` computes column widths and prints with go-pretty (`table.go`).

## Where things live

| What | Path | Use it for |
|---|---|---|
| `Mount` | `mounts.go` | The one data type for a mounted filesystem; JSON output is its serialisation |
| `mounts()` | `mounts_<os>.go` | Reading the OS mount table; one implementation per OS |
| `readLines`, `unescapeFstab`, `byteToString`, `intToString` | `mounts.go` | Shared helpers for the mount readers |
| `findMounts`, `deviceType` | `filesystems.go` | Matching a path argument to mounts; classifying a device |
| `FilterOptions`, `renderTables` | `groups.go` | Device grouping and `--hide`/`--only` filtering |
| `TableOptions`, `Column`, `printTable` | `table.go` | Table rendering, column widths and column ids |
| `stringToSize`, `sizeToString` | `table.go` | Parsing and formatting sizes |
| `stringToColumn`, `stringToSortIndex`, `columnIDs` | `table.go` | Mapping flag text to columns |
| `Theme`, `loadTheme`, `defaultThemeName` | `themes.go` | Colour themes |
| `defaultStyleName` | `style.go` | Table style default |
| `parseCommaSeparatedValues`, `validateGroups`, `findInKey` | `main.go` | Flag value parsing and wildcard matching |
| `TestGetFields` | `mounts_linux_test.go` | The existing test for mountinfo parsing |
