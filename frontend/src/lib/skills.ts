export interface SkillOption { name: string; category: string; aliases?: string[]; popular?: boolean }

const raw: Array<[string, string, string[]?, boolean?]> = [
  ['Java','Backend',['core java','java 17','java 21'],true],['Spring Boot','Backend',['springboot','spring'],true],
  ['Spring Security','Backend'],['Microservices','Backend',['micro services'],true],['REST APIs','Backend',['rest','restful','api'],true],
  ['Hibernate','Backend',['jpa']],['Node.js','Backend',['node','nodejs'],true],['Express.js','Backend',['express']],
  ['Python','Backend',[],true],['FastAPI','Backend'],['Django','Backend'],['Flask','Backend'],['Go','Backend',['golang']],
  ['C#','Backend',['csharp']],['.NET','Backend',['dotnet','asp.net']],['PHP','Backend'],['Laravel','Backend'],
  ['Ruby on Rails','Backend',['rails']],['GraphQL','Backend'],['gRPC','Backend'],['Kafka','Backend',['apache kafka'],true],
  ['Redis','Backend',[],true],['RabbitMQ','Backend'],['System Design','Backend',['hld','lld'],true],
  ['React','Frontend',['reactjs','react.js'],true],['TypeScript','Frontend',['ts'],true],['JavaScript','Frontend',['js'],true],
  ['Next.js','Frontend',['nextjs','next'],true],['Angular','Frontend',[],true],['Vue.js','Frontend',['vue']],
  ['HTML5','Frontend',['html']],['CSS3','Frontend',['css']],['Tailwind CSS','Frontend',['tailwind'],true],
  ['Redux','Frontend'],['React Native','Mobile'],['Flutter','Mobile'],['Kotlin','Mobile'],['Swift','Mobile'],
  ['Android','Mobile'],['iOS','Mobile'],
  ['PostgreSQL','Data',['postgres','psql'],true],['MySQL','Data',[],true],['SQL','Data',[],true],
  ['MongoDB','Data',['mongo']],['Oracle','Data'],['SQL Server','Data'],['Elasticsearch','Data'],
  ['pgvector','AI',['vector database','vector db']],['Pinecone','AI'],['Weaviate','AI'],['Qdrant','AI'],
  ['AWS','Cloud',['amazon web services'],true],['Microsoft Azure','Cloud',['azure']],['Google Cloud','Cloud',['gcp']],
  ['Docker','DevOps',[],true],['Kubernetes','DevOps',['k8s'],true],['CI/CD','DevOps',['cicd','jenkins','github actions'],true],
  ['Terraform','DevOps'],['Linux','DevOps'],['Git','Tools',['gitlab'],true],['GitHub','Tools'],['Maven','Tools'],['Gradle','Tools'],
  ['Generative AI','AI',['genai','gen ai'],true],['LLMs','AI',['large language models','llm'],true],
  ['RAG','AI',['retrieval augmented generation'],true],['Prompt Engineering','AI'],['Gemini API','AI',['gemini'],true],
  ['OpenAI API','AI',['openai','chatgpt']],['LangChain','AI'],['Hugging Face','AI'],['Machine Learning','AI',['ml'],true],
  ['Deep Learning','AI'],['NLP','AI',['natural language processing']],['Computer Vision','AI'],
  ['TensorFlow','AI'],['PyTorch','AI'],['scikit-learn','AI',['sklearn']],['Pandas','Data'],['NumPy','Data'],
  ['Data Structures','CS',['dsa'],true],['Algorithms','CS'],['Object-Oriented Programming','CS',['oop','oops']],
  ['Design Patterns','CS'],['JUnit','Quality'],['Unit Testing','Quality',['jest','pytest']],['Selenium','Quality'],
  ['Playwright','Quality'],['Cypress','Quality'],['Postman','Tools'],['Agile','Process',['scrum']],
  ['Figma','Design'],['UI/UX Design','Design',['ux','ui design']],['Product Management','Product'],
  ['Business Analysis','Product'],['Salesforce','Platform'],['SAP','Platform'],['ServiceNow','Platform'],
  ['Power BI','Data'],['Tableau','Data'],['Excel','Data'],['Spark','Data',['apache spark']],['Airflow','Data'],
  ['Snowflake','Data'],['dbt','Data'],['ETL','Data'],['Data Modeling','Data'],['Spring MVC','Backend'],['Spring Data JPA','Backend',['spring data']],
  ['Caching','Backend'],['Rate Limiting','Backend'],['Service Discovery','Backend'],['Scalability','Backend'],
  ['Embeddings','AI'],['Vector Search','AI'],['Structured Outputs','AI'],['AI Agents','AI'],
  ['Cassandra','Data'],['Docker Compose','DevOps'],['Azure DevOps','DevOps'],['Framer Motion','Frontend'],
  ['GSAP','Frontend'],['Integration Testing','Quality'],['Swagger/OpenAPI','Tools',['swagger','openapi']],
  ['Prisma','Backend'],['JWT','Backend'],['Eureka','Backend'],['API Gateway','Backend'],
  ['Microservices Architecture','Backend'],['API Design','Backend'],['Vector Databases','AI'],
]

export const SKILL_OPTIONS: SkillOption[] = raw.map(([name, category, aliases, popular]) => ({ name, category, aliases, popular }))
export const POPULAR_SKILLS = SKILL_OPTIONS.filter((s) => s.popular)

function score(option: SkillOption, q: string): number {
  const name = option.name.toLowerCase()
  const aliases = (option.aliases ?? []).map((a) => a.toLowerCase())
  if (name === q || aliases.includes(q)) return 100
  if (name.startsWith(q) || aliases.some((a) => a.startsWith(q))) return 90
  if (name.split(/[\s./-]+/).some((w) => w.startsWith(q))) return 80
  if (name.includes(q) || aliases.some((a) => a.includes(q))) return 65
  // subsequence fuzzy match, e.g. "spbt" -> Spring Boot
  let i = 0
  for (const ch of name.replace(/[^a-z0-9]/g, '')) if (ch === q[i]) i++
  return q.length >= 3 && i === q.length ? 40 : 0
}

export function searchSkills(query: string, selected: string[], limit = 8): SkillOption[] {
  const q = query.trim().toLowerCase()
  const taken = new Set(selected.map((s) => s.toLowerCase()))
  const pool = SKILL_OPTIONS.filter((s) => !taken.has(s.name.toLowerCase()))
  if (!q) return pool.filter((s) => s.popular).slice(0, limit)
  const scored = pool.map((option) => ({ option, score: score(option, q) + (option.popular ? 2 : 0) }))
  const strong = scored.filter((x) => x.score >= 65)
  return (strong.length ? strong : scored.filter((x) => x.score >= 40))
    .sort((a, b) => b.score - a.score || a.option.name.localeCompare(b.option.name))
    .slice(0, limit)
    .map((x) => x.option)
}

export function canonicalSkill(value: string): string {
  const q = value.trim().toLowerCase()
  const exact = SKILL_OPTIONS.find((s) => s.name.toLowerCase() === q || s.aliases?.some((a) => a.toLowerCase() === q))
  return exact?.name ?? value.trim()
}

export function extractSkillsFromText(text: string): string[] {
  const hay = ` ${text.toLowerCase()} `
  return SKILL_OPTIONS.filter((s) =>
    [s.name, ...(s.aliases ?? [])].some((term) => {
      const t = term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`(^|[^a-z0-9+#.])${t}([^a-z0-9+#.]|$)`).test(hay)
    }),
  ).map((s) => s.name).slice(0, 60)
}
