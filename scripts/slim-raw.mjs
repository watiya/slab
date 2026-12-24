// 받은 원본(data/raw)에서 모형을 만들 때 읽지 않는 항목을 덜어 낸다. 인자는 동네 id
// 덜어 낸 뒤 `pnpm data` 의 결과는 그대로다. build-data.mjs 가 새 태그를 읽게 되면 KEEP 에도 더한다
import { readFileSync, writeFileSync } from 'node:fs'

const KEEP = /^(name|name:ko|area|bridge|building|building:(levels|min_level|part)|height|min_height|roof:height|roof:levels|highway|historic|indoor|landuse|lanes|layer|leisure|location|man_made|natural|tomb|tunnel|width|roof:shape|barrier|tourism|railway|service)$/
const tags = (t) => Object.fromEntries(Object.entries(t ?? {}).filter(([k]) => KEEP.test(k)))
const line = (g) => g?.map((p) => p && { lat: p.lat, lon: p.lon })

for (const id of process.argv.slice(2)) {
  const file = `data/raw/${id}.json`
  const raw = JSON.parse(readFileSync(file, 'utf8'))
  const elements = raw.elements.map((e) => ({
    type: e.type, id: e.id,
    ...(e.type === 'node' && { lat: e.lat, lon: e.lon }),
    ...(e.geometry && { geometry: line(e.geometry) }),
    ...(e.members && { members: e.members.filter((m) => m.type === 'way').map((m) => ({ type: m.type, role: m.role, geometry: line(m.geometry) })) }),
    tags: tags(e.tags),
  })).filter((e) => e.type !== 'node' || e.tags.name || e.tags.natural)
  const text = JSON.stringify({ osm3s: raw.osm3s, elements }) // osm3s 에 받은 때와 저작권 글이 있다
  writeFileSync(file, text)
  console.log(id, `${(text.length / 1e6).toFixed(1)}MB`)
}
