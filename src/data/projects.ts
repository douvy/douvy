import type { ProjectImage } from "@/types";

export const FILTERS = ["All", "AI", "DeFi", "Tools", "NFT"] as const;
export type FilterType = (typeof FILTERS)[number];
export type ProjectCategory = Exclude<FilterType, "All">;

export interface Project {
  id: string;
  name: string;
  url?: string;
  categories: ProjectCategory[];
  /** Each string renders as its own paragraph. */
  description: string[];
  images: ProjectImage[];
  /** The card at the top of the default view sits flush under the filter bar. */
  flushTop?: boolean;
}

export const PROJECTS: Project[] = [
  {
    id: "blobflow",
    name: "BlobFlow",
    url: "https://blobflow.com/",
    categories: ["Tools", "DeFi"],
    description: [
      "Layer 2 chains pay to post their data on Ethereum in something called blobs. Track who's buying up all that space and how much they're paying in real time.",
    ],
    images: [
      {
        src: "/img/blobflow.mp4",
        alt: "BlobFlow",
        width: 1484,
        height: 766,
      },
    ],
    flushTop: true,
  },
  {
    id: "arriba",
    name: "Arriba",
    url: "https://arriba.com/",
    categories: ["DeFi"],
    description: [
      "Designed and built the interface for a crypto trading platform. Trade spot or with leverage, or put money in automated funds paying 5.25% APY. Deposit and withdraw in crypto or fiat.",
    ],
    images: [
      { src: "/img/arriba.jpg", alt: "Arriba" },
      { src: "/img/arriba-1.jpg", alt: "Arriba" },
    ],
  },
  {
    id: "gripto",
    name: "Gripto",
    url: "https://gripto.io/",
    categories: ["Tools"],
    description: [
      "Crypto prices. Zero bloat.",
    ],
    images: [
      {
        src: "/img/gripto.mp4",
        alt: "gripto",
        width: 1484,
        height: 766,
      },
    ],
  },
  {
    id: "how-agents-think",
    name: "How Agents Think",
    url: "https://howagentsthink.com/",
    categories: ["AI"],
    description: [
      "Watch an AI agent work through a task step by step. See what happens when its plan falls apart or it runs out of memory.",
    ],
    images: [
      {
        src: "/img/how-agents-think.mp4",
        alt: "How Agents Think",
        width: 1484,
        height: 766,
      },
    ],
  },
  {
    id: "dgenesis",
    name: "dGenesis",
    url: "https://dgenesis.io/",
    categories: ["NFT"],
    description: [
      "Co-founded a collection of community-owned generative art. It sold out in two hours by word of mouth.",
      "First L2 bridgeable NFT on Arbitrum.",
    ],
    images: [
      {
        src: "/img/dgenesis.mp4",
        alt: "dGen Automatons",
        width: 1484,
        height: 766,
      },
    ],
  },
  {
    id: "cantoscan",
    name: "Cantoscan",
    categories: ["Tools"],
    description: [
      "Won the grand prize at the Canto Hackathon. Built in two weeks. Block explorer that lets you look up any transaction, address, or contract in real time.",
    ],
    images: [
      { src: "/img/cantoscan.jpg", alt: "cantoscan" },
      { src: "/img/cantoscan-1.jpg", alt: "cantoscan" },
    ],
  },
  {
    id: "shishi",
    name: "Shishi",
    url: "https://shishi520.io/",
    categories: ["NFT"],
    description: [
      "Fully hand-crafted site for a neochibi NFT collection inspired by net art and Y2K fashion. Built a dress-up tool where you swap outfits on your doll and save it as an image.",
    ],
    images: [
      { src: "/img/shishi.mp4", alt: "Shishi builder", width: 1484, height: 766 },
    ],
  },
  {
    id: "btctooling",
    name: "BTC Tooling",
    url: "https://btctooling.com/",
    categories: ["Tools"],
    description: [
      "Track Bitcoin's price, see where buyers and sellers are lining up, and get a feel for market sentiment on X. Includes a live order book and a countdown to the next halving.",
    ],
    images: [
      { src: "/img/btc-dashboard.jpg", alt: "Bitcoin Dashboard" },
      { src: "/img/btc-dashboard-1.jpg", alt: "Bitcoin Dashboard" },
    ],
  },
  {
    id: "remilianet",
    name: "RemiliaNET Stats",
    url: "https://remiliastats.com/",
    categories: ["Tools"],
    description: [
      "Leaderboard for a social identity platform, with a profile page for every user. Search for anyone and see how they stack up against the rest of the network.",
    ],
    images: [
      { src: "/img/remilia-stats.jpg", alt: "RemiliaNET" },
      { src: "/img/remilia-stats-1.jpg", alt: "RemiliaNET" },
    ],
  },
  {
    id: "propix",
    name: "Propix Agent",
    categories: ["AI"],
    description: [
      "An autonomous AI agent that makes NFL and NBA player prop picks. It weighs projections, injuries, news, and DraftKings odds before deciding whether a bet is worth taking. Bet sizes shrink during losing streaks.",
      "49-30. 62% win rate. +16% ROI.",
    ],
    images: [{ src: "/img/propix.mp4", alt: "Propix Agent", width: 1484, height: 766 }],
  },
  {
    id: "zaarflip",
    name: "Zaar Flip",
    categories: ["DeFi"],
    description: [
      "Onchain coin flip, provably fair. Choose how many coins to flip and how many need to land your way. Let Turbo mode keep flipping for you, or play as the house and take the other side of each bet.",
    ],
    images: [
      { src: "/img/zaar-flip.jpg", alt: "Zaar Flip" },
      { src: "/img/zaar-flip-1.jpg", alt: "Zaar Flip" },
    ],
  },
];
