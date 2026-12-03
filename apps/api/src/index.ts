import dotenv from "dotenv";
import {resolve} from "node:path";
import { createApp } from "./app.js";
import {
    GeminiExplanationProvider
} from "@release-risk/analysis";
dotenv.config({
    path: resolve(process.cwd(),"../../.env")
});

// Initialize the optional AI provider.
const geminiProvider = new GeminiExplanationProvider();

const app = createApp({ aiProvider: geminiProvider });
const port = Number(process.env.PORT ?? 4000);

app.listen(port, ()=>{
    console.log(`Release Risk API running at http://localhost:${port}`);
});