import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const maxFileSize = 100 * 1024;
const outputDirectory = new URL("../public/portfolio/", import.meta.url);

const images = [
  {
    capture: "https://vanilla-studio-nine.vercel.app/",
    fileName: "vanilla-studio.webp",
    // The site opens with a logo intro; wait for it to finish.
    wait: 9000,
    // Blur the city on the left edge and the owner's name at the bottom (the site never shows either).
    blur: [
      { left: 20, top: 300, width: 50, height: 330 },
      { left: 600, top: 545, width: 600, height: 85 },
    ],
  },
  {
    capture: "https://tapecaria-finna.vercel.app/",
    fileName: "tapecaria-finna.webp",
  },
  {
    url: "https://chacarasmorrogrande.com.br/og-image.jpg",
    fileName: "chacaras-morro-grande.webp",
  },
  {
    // Real capture of the live site (no social image used), 1200×630 like the others.
    capture: "https://nexbr.vercel.app/",
    fileName: "nexbr.webp",
  },
  {
    url: "https://doradoces.com.br/assets/brand/og-dora.png",
    fileName: "dora-doces.webp",
  },
];

async function toWebp(input) {
  for (let quality = 80; quality >= 40; quality -= 4) {
    const image = await sharp(input)
      .resize({ width: 1200 })
      .webp({ quality, effort: 6 })
      .toBuffer();

    if (image.length <= maxFileSize) return image;
  }

  throw new Error("A imagem não ficou abaixo de 100 KB sem reduzir demais a qualidade.");
}

// Blurs rectangles given in 1200×630 coordinates on an image of any scale.
async function blurAreas(input, areas) {
  if (!areas?.length) return input;
  const { width } = await sharp(input).metadata();
  const k = width / 1200;
  const patches = await Promise.all(
    areas.map(async (area) => {
      const box = {
        left: Math.round(area.left * k),
        top: Math.round(area.top * k),
        width: Math.round(area.width * k),
        height: Math.round(area.height * k),
      };
      const input2 = await sharp(input)
        .extract(box)
        .blur(18 * k)
        .toBuffer();
      return { input: input2, left: box.left, top: box.top };
    }),
  );
  return sharp(input).composite(patches).png().toBuffer();
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download retornou HTTP ${response.status}.`);
  return Buffer.from(await response.arrayBuffer());
}

async function capture(url, wait = 2500) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 2,
    });
    await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(wait);
    return await page.screenshot({ type: "png" });
  } finally {
    await browser.close();
  }
}

await mkdir(outputDirectory, { recursive: true });

// Optional filter: `npm run portfolio:miniaturas -- vanilla` updates only the matching files.
const only = process.argv.slice(2);
const selected = only.length
  ? images.filter((image) => only.some((name) => image.fileName.includes(name)))
  : images;

let failures = 0;
for (const image of selected) {
  try {
    const source = image.capture
      ? await capture(image.capture, image.wait)
      : await download(image.url);
    const output = await toWebp(await blurAreas(source, image.blur));
    await writeFile(new URL(image.fileName, outputDirectory), output);
    console.log(`${image.fileName}: ${(output.length / 1024).toFixed(1)} KB`);
  } catch (error) {
    failures += 1;
    console.error(`${image.fileName}: ${error.message}`);
  }
}

if (failures > 0) process.exitCode = 1;
