import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../app/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed the database.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const DEMO_MONITORS = [
  {
    name: "Hacker News",
    url: "https://news.ycombinator.com",
    frequency: "DAILY" as const,
  },
  {
    name: "GitHub Status",
    url: "https://www.githubstatus.com",
    frequency: "EVERY_6_HOURS" as const,
  },
  {
    name: "OpenAI Status",
    url: "https://status.openai.com",
    frequency: "EVERY_6_HOURS" as const,
  },
  {
    name: "Web Scraping — Wikipedia",
    url: "https://en.wikipedia.org/wiki/Web_scraping",
    frequency: "WEEKLY" as const,
  },
];

async function main() {
  const user = await prisma.user.upsert({
    where: {
      email: "demo@radardesk.local",
    },
    update: {
      name: "Demo User",
    },
    create: {
      email: "demo@radardesk.local",
      name: "Demo User",
    },
  });

  console.log(`Seeded demo user: ${user.email}`);

  // Seed demo monitors (upsert by URL to avoid duplicates)
  for (const monitor of DEMO_MONITORS) {
    const existing = await prisma.monitor.findFirst({
      where: { userId: user.id, url: monitor.url },
    });

    if (existing) {
      console.log(`Monitor already exists: ${monitor.name}`);
    } else {
      await prisma.monitor.create({
        data: { userId: user.id, ...monitor },
      });
      console.log(`Seeded monitor: ${monitor.name}`);
    }
  }
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  });

