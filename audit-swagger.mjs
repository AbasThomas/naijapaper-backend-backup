import http from 'http';

const data = await new Promise((resolve, reject) => {
  const req = http.get('http://localhost:3000/api/docs-json', { timeout: 15000 }, (res) => {
    const chunks = [];
    res.on('data', chunk => chunks.push(chunk));
    res.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString()));
      } catch(e) {
        reject(new Error('JSON parse failed: ' + e.message));
      }
    });
  });
  req.on('error', reject);
  req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
});

const paths = Object.keys(data.paths);
let ops = 0, withSummary = 0, noSummary = [], withBody = 0, noBody = [];

for (const [path, methods] of Object.entries(data.paths)) {
  for (const [method, op] of Object.entries(methods)) {
    ops++;
    if (op.summary) withSummary++;
    else noSummary.push(`${method.toUpperCase()} ${path}`);
    if (['post', 'patch'].includes(method)) {
      if (op.requestBody) withBody++;
      else noBody.push(`${method.toUpperCase()} ${path}`);
    }
  }
}

const tags = {};
for (const methods of Object.values(data.paths)) {
  for (const op of Object.values(methods)) {
    for (const tag of (op.tags || [])) {
      tags[tag] = (tags[tag] || 0) + 1;
    }
  }
}

console.log('\n=== SWAGGER AUDIT REPORT ===\n');
console.log(`Total paths:      ${paths.length}`);
console.log(`Total operations: ${ops}`);
console.log(`With summary:     ${withSummary} / ${ops} (${Math.round(withSummary/ops*100)}%)`);
console.log(`Missing summary:  ${noSummary.length}`);
console.log(`POST/PATCH with requestBody:    ${withBody}`);
console.log(`POST/PATCH missing requestBody: ${noBody.length}`);

console.log('\n--- Endpoints per tag ---');
Object.entries(tags).sort().forEach(([tag, count]) => console.log(`  ${tag}: ${count}`));

if (noSummary.length > 0) {
  console.log('\n--- Missing @ApiOperation summary ---');
  noSummary.forEach(e => console.log(`  ${e}`));
}

if (noBody.length > 0) {
  console.log('\n--- POST/PATCH missing @ApiBody ---');
  noBody.forEach(e => console.log(`  ${e}`));
}

console.log('\n=== END ===\n');
