import { apiBase } from "./config";
import { leadModel } from "./plans";

/** First requests, the same as in the website's docs. */
export const snippets = [
	{
		id: "curl",
		label: "cURL",
		code: `curl ${apiBase}/chat/completions \\
  -H "Authorization: Bearer $CHEAPSEEK_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${leadModel.id}",
    "messages": [{"role": "user", "content": "Hello"}]
  }'`,
	},
	{
		id: "python",
		label: "Python",
		code: `import os
from openai import OpenAI

client = OpenAI(
    base_url="${apiBase}",
    api_key=os.environ["CHEAPSEEK_API_KEY"],
)

completion = client.chat.completions.create(
    model="${leadModel.id}",
    messages=[{"role": "user", "content": "Hello"}],
)
print(completion.choices[0].message.content)`,
	},
	{
		id: "typescript",
		label: "TypeScript",
		code: `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${apiBase}",
  apiKey: process.env.CHEAPSEEK_API_KEY,
});

const completion = await client.chat.completions.create({
  model: "${leadModel.id}",
  messages: [{ role: "user", content: "Hello" }],
});
console.log(completion.choices[0].message.content);`,
	},
] as const;
