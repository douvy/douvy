import type { ProjectImage } from "@/types";

export const FILTERS = ["All", "AI", "DeFi", "Tools", "NFT"] as const;
export type FilterType = (typeof FILTERS)[number];
export type ProjectCategory = Exclude<FilterType, "All">;

export interface Project {
  id: string;
  name: string;
  url?: string;
  categories: ProjectCategory[];
  /**
   * Each string renders as its own paragraph. The first says what it is;
   * any after it are results (a prize, a record), which the card sets
   * apart: see `.project-description p + p` in globals.css.
   */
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
      "Designed and built the interface for a crypto trading platform. Trade spot or with leverage, earn 5.25% APY through automated funds, and move money in and out using crypto or fiat.",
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
      "Co-founded a collection of community-owned generative art.",
      "Sold out in two hours by word of mouth. First L2 bridgeable NFT on Arbitrum.",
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
      "Built a block explorer in two weeks. Look up any transaction, address, or smart contract in real time.",
      "Won the grand prize at the Canto Hackathon.",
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
      "Bitcoin dashboard with live prices, an order book, market analysis, sentiment on X, and a countdown to the next halving. Pulls data from Coinbase, Binance, and Bitfinex over WebSockets.",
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
      "A leaderboard and individual profiles for every user on RemiliaNET. Syncs the entire network in the background, with Redis powering search and rankings.",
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
      "An autonomous AI agent that picks NFL and NBA player props. It weighs projections, injuries, news, and DraftKings odds before deciding whether to place a bet and how much to wager.",
      "Experiment concluded after 79 bets. 49–30. 62% win rate. +16% ROI.",
    ],
    images: [{ src: "/img/propix.mp4", alt: "Propix Agent", width: 1484, height: 766 }],
  },
  {
    id: "zaarflip",
    name: "Zaar Flip",
    categories: ["DeFi"],
    description: [
      "A provably fair onchain coin flip. Choose how many coins to flip and how many need to land your way. You can even play as the house and take the other side of each bet.",
    ],
    images: [
      { src: "/img/zaar-flip.mp4", alt: "Zaar Flip", width: 1484, height: 766 },
    ],
  },
];
