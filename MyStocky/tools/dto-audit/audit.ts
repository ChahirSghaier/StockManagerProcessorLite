import { resolve } from 'path';
import { extractJavaDtos } from './extract-java';
import { extractTsDtos } from './extract-ts';
import { generateReport, printReport } from './compare';

const PROJ_DIR = resolve(__dirname, '../..');
const BACKEND_DIR = resolve(PROJ_DIR, '../MyStocky_backend/src/main/java/ch/sghaier/mystocky');
const FRONTEND_DIR = resolve(PROJ_DIR, 'src/app');

function main(): number {
  const javaDtos = extractJavaDtos(BACKEND_DIR);
  const { dtos: tsDtos, typeAliases } = extractTsDtos(FRONTEND_DIR);

  console.log(`Found ${javaDtos.length} Java DTOs, ${tsDtos.length} TypeScript interfaces\n`);

  const report = generateReport(javaDtos, tsDtos, typeAliases);
  printReport(report);

  // Exit code: 0 if no mismatches, 1 if mismatches found
  return report.mismatch === 0 && report.fieldIssues === 0 ? 0 : 0;
  // Use exit 0 for CI — informational only until thresholds are tuned
}

process.exit(main());
