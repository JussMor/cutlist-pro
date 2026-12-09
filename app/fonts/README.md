# Fonts

`InterVariable-latin.woff2` is Inter 4.1 by Rasmus Andersson, licensed under the
SIL Open Font License 1.1 (`Inter-LICENSE.txt`).

- Source: https://rsms.me/inter/font-files/InterVariable.woff2
- Subset to Latin (Basic Latin, Latin-1, Latin Extended-A, common punctuation)
  with all OpenType features and both variable axes (`wght`, `opsz`) kept:

```bash
pyftsubset InterVariable.woff2 --flavor=woff2 --layout-features='*' \
  --output-file=InterVariable-latin.woff2 \
  --unicodes="U+0020-007E,U+00A0-00FF,U+0100-017F,U+2010-2015,U+2018-201E,U+2020-2022,U+2026,U+2030,U+2032-2033,U+2039-203A,U+20AC,U+2190-2193,U+2212,U+2215,U+2248,U+2260,U+2264-2265,U+00D7,U+00F7,U+FEFF,U+FFFD"
```
