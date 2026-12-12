// Families that run in Node (21.2b): one JSON per family in docs/eval/resultados/.
import type { Case, EvalFixture } from "../lib";
import { archiveCases, archiveFixtures, cadCases, cadFixtures, fontCases, fontFixtures, modelCases, modelFixtures } from "./otros";
import { dataGroups } from "./datos";
import { officeCases, officeFixtures } from "./oficina";
import { pdfWordCases, pdfWordFixtures } from "./pdfword";
import { pdfKeyCases, pdfKeyFixtures } from "./pdfclave";
import { pdfTablesCases, pdfTablesFixtures } from "./pdftablas";
import { imageGroups } from "./imagenes";
import { sheetGroups } from "./hojas";
import { subtitleGroups } from "./subtitulos";
import { utilityGroups } from "./utilidades";

interface Family {
  groups: { cases: Case[]; fixtures: () => Promise<EvalFixture[]> }[];
}

export const families: Record<string, Family> = {
  datos: { groups: dataGroups },
  hojas: { groups: sheetGroups },
  subtitulos: { groups: subtitleGroups },
  fuentes: { groups: [{ cases: fontCases, fixtures: fontFixtures }] },
  cad: { groups: [{ cases: cadCases, fixtures: cadFixtures }] },
  modelos3d: { groups: [{ cases: modelCases, fixtures: modelFixtures }] },
  comprimidos: { groups: [{ cases: archiveCases, fixtures: archiveFixtures }] },
  imagenes: { groups: imageGroups },
  utilidades: { groups: utilityGroups },
  pdfclave: { groups: [{ cases: pdfKeyCases, fixtures: pdfKeyFixtures }] },
  pdftablas: { groups: [{ cases: pdfTablesCases, fixtures: pdfTablesFixtures }] },
  pdfword: { groups: [{ cases: pdfWordCases, fixtures: pdfWordFixtures }] },
  oficina: { groups: [{ cases: officeCases, fixtures: officeFixtures }] },
};
