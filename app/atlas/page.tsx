import AtlasExplorer, { type AtlasGeoFeature } from "@/components/atlas/atlas-explorer";
import { getAtlasData } from "@/lib/atlas";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

export default async function AtlasPage() {
  const data = await getAtlasData();
  const [mapSvg, geoFeatures] = await Promise.all([readMapSvg(), readGeoFeatures()]);
  return <AtlasExplorer initialData={data} mapSvg={mapSvg} geoFeatures={geoFeatures} />;
}

async function readMapSvg() {
  try {
    return await readFile(path.join(process.cwd(), "public/maps/electronic-atlas-world.svg"), "utf8");
  } catch {
    return null;
  }
}

async function readGeoFeatures() {
  try {
    const content = await readFile(path.join(process.cwd(), "public/maps/atlas-countries.geojson"), "utf8");
    const payload = JSON.parse(content) as { features?: AtlasGeoFeature[] };
    return payload.features ?? [];
  } catch {
    return [];
  }
}
