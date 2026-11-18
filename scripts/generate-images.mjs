// placeholdery grafik (własne, generowane przez sharp - bez zewnętrznych praw)
import sharp from "sharp";

const colors = { cpu: "#2b6cb0", gpu: "#2f855a", ram: "#b7791f", disk: "#6b46c1" };
for (const [name, color] of Object.entries(colors)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">
<rect width="400" height="300" fill="${color}"/>
<text x="200" y="165" font-family="Arial" font-size="72" fill="#fff" text-anchor="middle">${name.toUpperCase()}</text></svg>`;
  await sharp(Buffer.from(svg)).webp().toFile(`public/images/products/${name}.webp`);
}
