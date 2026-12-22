# Third-party notices

housekeeper itself is MIT-licensed (see [LICENSE](../LICENSE)). The benchmark contains material from the open-source projects it runs on. That material keeps its original license, listed below.

| Project | License | Copyright | What this repository contains from it |
|---|---|---|---|
| [saleor/saleor](https://github.com/saleor/saleor) | BSD-3-Clause | Copyright (c) 2020-2023, Saleor Commerce | Test files from, or based on, upstream pull requests, used as hidden tests: `tasks/saleor/*/hidden/**`. Excerpts in `setups/saleor*.patch` and in run diffs under `results*/saleor/**`. |
| [Netflix/dispatch](https://github.com/Netflix/dispatch) | Apache-2.0 | Copyright Netflix, Inc. | Test files from, or based on, upstream pull requests, used as hidden tests: `tasks/dispatch/*/hidden/**`. Excerpts in `setups/dispatch*.patch` and in run diffs under `results*/dispatch/**`. |
| [fastapi/full-stack-fastapi-template](https://github.com/fastapi/full-stack-fastapi-template) | MIT | Copyright (c) 2019 Sebastián Ramírez | Test files from, or based on, the project's tests, used as hidden tests: `tasks/fastapi-template/*/hidden/**`. Excerpts in `setups/fastapi-template*.patch` and in run diffs under `results*/fastapi-template/**`. |
| [gothinkster/golang-gin-realworld-example-app](https://github.com/gothinkster/golang-gin-realworld-example-app) | MIT | Copyright (c) 2017 wangzitian0 | Excerpts in `setups/golang-gin*.patch` and in run diffs under `results*/golang-gin/**`. The hidden tests in `tasks/golang-gin/` were written for this benchmark. |
| [muesli/duf](https://github.com/muesli/duf) | MIT | Copyright (c) 2020 Christian Muehlhaeuser | Paths, names and short excerpts of its source in the docs a housekeeper setup wrote for it, under `trials/duf/**`. |
| [gothinkster/node-express-realworld-example-app](https://github.com/gothinkster/node-express-realworld-example-app) | None published | The project's authors | Short excerpts of its source, as context lines, in run diffs under `results*/express-realworld/**`. The hidden tests in `tasks/express-realworld/` and the setup patch were written for this benchmark. |

## License texts

- **MIT:** https://opensource.org/license/mit
- **BSD-3-Clause:** https://opensource.org/license/bsd-3-clause. Redistributions keep the copyright notice above, this list of conditions and the disclaimer; the names of Saleor Commerce and its contributors aren't used to endorse this project.
- **Apache-2.0:** https://www.apache.org/licenses/LICENSE-2.0. Files that may be modified are the hidden tests listed above. Netflix/dispatch publishes no NOTICE file.

To have material removed, open an issue.
