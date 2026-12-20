export const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

// The real, complete 100-category software taxonomy this registry is organized
// around (docs/acrylbelnds_100ctgs/acrylbelnds_100ctgs.md in the acryl repo).
// A category with zero Blends is still a real, addressable node — not hidden —
// per the design doc's own "no Blends here yet" empty state.
/** A subcategory with its own page content: a short address (`/blends/ai/ade`), what it is, and screenshots of the Blends in it. */
export interface SubcategoryDetail {
  readonly name: string;
  readonly slug: string;
  readonly summary: string;
  readonly paragraphs: readonly string[];
  readonly gallery: readonly { readonly src: string; readonly caption: string }[];
}

export interface Subcategory {
  readonly name: string;
  readonly slug: string;
  readonly detail?: SubcategoryDetail;
}

const ADE: SubcategoryDetail = {
  name: "Agent Development Environment (ADE)",
  slug: "ade",
  summary: "Where people and coding agents build software together: projects and git worktrees, the agent's chat, terminals with Claude Code, Codex or any other agent, and the files and changes they work on.",
  paragraphs: [
    "An ADE is an IDE built around agents rather than around an editor. ACRYL ADE is ACRYL's development environment as a Blend (the workbench of the earlier ACRYL IDE), in an app you create with one command and grow with plugins like any other Blend.",
    "On the left, your projects with their branches and worktrees, and the chats and terminals open on each. In the middle, tabs: the agent's chat, terminals, a browser, files, diffs, a board and docs. From the + menu you open Claude, Codex, Grok, GitHub Copilot, OpenCode, Pi and more, each in its own terminal tab beside the chat.",
  ],
  gallery: [
    { src: "/img/blends/ai/ade-workbench.jpg", caption: "ACRYL ADE: projects and branches on the left, the agent's chat in the middle." },
    { src: "/img/blends/ai/ade-agents.jpg", caption: "The + menu: terminals, browser, files, diffs, boards, docs, and the coding agents." },
  ],
};

const SDE: SubcategoryDetail = {
  name: "Synthetic Data Engine (SDE)",
  slug: "sde",
  summary: "Turn real codebases into reviewed, anonymized training data for coding models: secrets, personal data and the project's names removed, the engineering kept, nothing sent anywhere without your approval.",
  paragraphs: [
    "AI labs need real engineering, not toy code, to train coding agents. Companies have it, but cannot hand over their source. A Synthetic Data Engine sits in between: it reads a codebase on the owner's machine, keeps the architecture and the know-how, and removes what identifies the company, its people and its systems.",
    "ACRYL SDE is a fork of ACRYL ADE with the engine inside. It scans a project folder without running it, finds secrets, personal data, private hosts and the project's own words, rewrites them, extracts modules, layers and engineering patterns, checks the output again, and packages a Training Unit with privacy, security, similarity and quality reports. The owner reviews every unit and signs it; only an approved unit is exported, to a local folder. Next: re-implementing the extracted architecture as new synthetic code, and delivery into prepared dataset infrastructure behind the same approval.",
  ],
  gallery: [
    { src: "/img/blends/ai/sde-workbench.jpg", caption: "A run inside the IDE: 339 files read, 219 private items found, none left in the output." },
    { src: "/img/blends/ai/sde-code.jpg", caption: "Reading what will be packaged: emails and names replaced, the code unchanged." },
    { src: "/img/blends/ai/sde-home.jpg", caption: "A new run: the project folder, the words to remove, and what the engine guarantees." },
  ],
};

const AGENTIC_APPS: SubcategoryDetail = {
  name: "Agentic Applications Marketplace",
  slug: "agentic-app-marketplaces",
  summary: "Where agentic apps are found, made, started and shared: a list of your apps, new ones from a starter or a published Blend, and the plugins that move between them.",
  paragraphs: [
    "An agentic application is an app with agents inside it: they read it, change it and grow it with you while it runs. A marketplace for them is not a download page; it is the place where you pick a starting point, create your own copy, pull plugins into it and share the ones that work.",
    "ACRYL Control Center is that place for ACRYL: every app you have, with its surface (web or desktop), started and stopped from one list; a new app from a starter or from any Blend of this registry; plugins to pull and to share; and the Blends agents (chat, Claude Code, Codex, Pi) on the right.",
  ],
  gallery: [],
};

const CONTENT_CREATION: SubcategoryDetail = {
  name: "Content creation",
  slug: "content-creation",
  summary: "One rough recording in, everything you post out: the finished video, vertical shorts, a thumbnail and the posts for every platform, made with an AI editor you keep the final say over.",
  paragraphs: [
    "Content creation apps turn what you record into what you publish. You talk into a phone or a webcam once, with the long takes, the mistakes and the \"ums\"; the app cuts them, makes the sound like a studio's, adds captions, music and a title, and writes the words that go with the video.",
    "ACRYL Content Machine is that app as a Blend. It transcribes the recording, suggests every filler word, earlier take and long pause to cut (keep any with one click), cleans the sound to podcast level, draws captions, a title card and pictures over the video with HyperFrames, picks the best moments as vertical shorts, makes a thumbnail, and writes the YouTube, LinkedIn, Instagram and X posts from your brand. The ACRYL agent runs every step from the chat, and every step is a plugin you can switch off or replace.",
  ],
  gallery: [
    { src: "/img/blends/media/content-machine-visuals.jpg", caption: "Captions, title card, music and b-roll, with the finished video beside them." },
    { src: "/img/blends/media/content-machine-cut.jpg", caption: "Transcript and cut: fillers, an earlier take and long pauses found, each one kept or cut with a click." },
    { src: "/img/blends/media/content-machine-shorts.jpg", caption: "Vertical shorts of the best moments, and a thumbnail with a headline." },
  ],
};

const DENTAL_CLINIC: SubcategoryDetail = {
  name: "Dental Clinic",
  slug: "dental-clinic",
  summary: "A dental practice as one Blend: a modern website in German and English, online booking with free slots from the practice's schedules, breaks and closures, and a practice admin for requests, hours and holidays.",
  paragraphs: [
    "A dental practice website has to do three things at once: show treatments, team, hours and the practice clearly; let patients request a real free time without any chance of double-booking; and let the team keep hours, closures and appointments current without calling anyone. The Dental Clinic Blend does all three in one app.",
    "ACRYL Dental Clinic is that Blend: a public website in German and English with treatments, team, practice, new patients, insurance, FAQ, contact and an editable YouTube hero video; online booking where a request holds its slot for 48 hours, confirmed with an email and calendar file and a cancel or reschedule link, with a day-before reminder; and a practice admin for bookings, day and week schedules, opening hours, closures, staff schedules, blocked times and a first-run team account. Demo content is the fictional practice Dr. Muster in Vienna; a real practice's facts and texts are changed without editing code.",
  ],
  gallery: [
    { src: "/img/blends/healthcare/dental-clinic-home.jpg", caption: "Home: the editable hero video, the practice promise, treatments and team." },
    { src: "/img/blends/healthcare/dental-clinic-booking.jpg", caption: "Online booking: treatment, practitioner or any, and the free slots worked out from hours, breaks and blocks." },
    { src: "/img/blends/healthcare/dental-clinic-admin.jpg", caption: "Practice admin: the day schedule per practitioner with breaks and blocks, open requests, opening hours and closures." },
  ],
};


const PHYSIOTHERAPY: SubcategoryDetail = {
  name: "Physiotherapy",
  slug: "physiotherapy",
  summary: "A physiotherapy practice as one Blend: a modern website in German and English, online booking with 30, 45 or 60 minute sessions, treatment series on a prescription with a private upload, home visits with an address, and a practice admin for requests, series, hours and holidays.",
  paragraphs: [
    "A physiotherapy practice website has to do three things at once: show treatments, therapists, hours and the practice clearly; let patients request a real free time without any chance of double-booking; and let the team keep hours, appointments, prescriptions and treatment series current without calling anyone. The Physiotherapy Blend does all three in one app.",
    "ACRYL Physiotherapy is that Blend: a public website in German and English with treatments, team specialisations, practice, new patients, prescriptions and costs, FAQ, contact and an editable hero video; online booking where a request holds its slot for 48 hours, confirmed with an email and calendar file and a cancel or reschedule link, with a day-before reminder, a home-visit address, an optional prescription upload (PDF, JPEG or PNG, stored privately) and a series code with the remaining sessions; and a practice admin for bookings, day and week schedules, series and prescriptions, opening hours, closures, therapist schedules, blocked times, treatments with 30, 45 or 60 minute sessions and a first-run team account. Demo content is the fictional practice Physiotherapie Muster in Vienna; a real practice's facts and texts are changed without editing code.",
  ],
  gallery: [
    { src: "/img/blends/healthcare/physiotherapy-home.jpg", caption: "Home: the hero, the practice promise, treatments with 30, 45 or 60 minute sessions and the team." },
    { src: "/img/blends/healthcare/physiotherapy-booking.jpg", caption: "Online booking: treatment, therapist or any, and the free slots worked out from hours, breaks and blocks." },
    { src: "/img/blends/healthcare/physiotherapy-admin.jpg", caption: "Series and prescriptions: sessions on a prescription with the counted and remaining units and the admin-only prescription download." },
  ],
};

/** The subcategories that have a page of their own, by the name the taxonomy lists them under. */
const DETAILS: readonly SubcategoryDetail[] = [ADE, SDE, AGENTIC_APPS, CONTENT_CREATION, DENTAL_CLINIC, PHYSIOTHERAPY];

const categoriesRaw: { name: string; subs: string[] }[] = [
  { name: "System", subs: ["Operating systems", "Agentic operating systems", "Kernels", "Device drivers", "Firmware", "Boot software", "System utilities"] },
  { name: "Application", subs: ["Productivity", "Personal information management", "Communication", "Collaboration"] },
  { name: "Business", subs: ["ERP", "CRM", "Finance", "Payments", "HR", "Project management", "Procurement", "Operations"] },
  { name: "Developer", subs: ["Code editors", "IDEs", "Version control", "Build tools", "Language tooling", "Dependency management", "Testing", "API development", "Developer collaboration"] },
  { name: "AI", subs: [ADE.name, SDE.name, "AI assistants", "AI agents", "Agent infrastructure", "Machine learning software", "Generative AI", "AI infrastructure", "AI safety"] },
  { name: "Data", subs: ["Databases", "Data engineering", "Data platforms", "Data governance"] },
  { name: "Analytics", subs: ["Business intelligence", "Data science", "Product analytics", "Web analytics", "Observability analytics"] },
  { name: "Cloud", subs: ["Cloud infrastructure", "Cloud management", "Container infrastructure", "Cloud platforms"] },
  { name: "DevOps", subs: ["CI/CD", "Infrastructure automation", "Observability", "Reliability"] },
  { name: "Networking", subs: ["Network infrastructure", "Network services", "Network management"] },
  { name: "Cybersecurity", subs: ["Endpoint security", "Network security", "Identity security", "Application security", "Cloud security", "Security operations", "Privacy"] },
  { name: "Internet", subs: ["Browsers", "Search", "Web servers", "Internet publishing"] },
  { name: "Media", subs: [CONTENT_CREATION.name, "Graphics", "Video", "Audio", "Music", "Plugins"] },
  { name: "3D / CAD / Design", subs: ["CAD", "3D", "BIM", "CAM", "CAE"] },
  { name: "Scientific & Engineering", subs: ["Mathematics", "Statistics", "Science", "Engineering"] },
  { name: "Industrial", subs: ["Manufacturing", "Industrial control", "Digital twins"] },
  { name: "Robotics", subs: ["Robot operating systems", "Motion planning", "Navigation", "SLAM", "Computer vision"] },
  { name: "Embedded / IoT", subs: ["IoT platforms", "Smart devices"] },
  { name: "Automotive", subs: ["Infotainment", "Navigation", "ADAS", "Autonomous driving", "Vehicle operating systems"] },
  { name: "Aerospace / Aviation", subs: ["Flight control", "Avionics", "Navigation", "Air traffic control", "Mission control"] },
  { name: "Geographic", subs: ["GIS", "Navigation", "Remote sensing"] },
  { name: "Education", subs: ["Learning management systems", "Course platforms", "Virtual classrooms", "Assessment tools"] },
  { name: "Healthcare", subs: [DENTAL_CLINIC.name, PHYSIOTHERAPY.name, "Clinical", "Patient software", "Medical devices"] },
  { name: "Finance & Fintech", subs: ["Banking", "Trading", "Fintech", "Crypto"] },
  { name: "Legal", subs: ["Legal research", "Case management", "Contract lifecycle management", "Compliance"] },
  { name: "Government / Public Sector", subs: ["Tax administration", "Identity systems", "E-government portals", "Public records"] },
  { name: "Military / Defense", subs: ["Command and control", "Intelligence systems", "Battlefield management", "Simulation"] },
  { name: "Retail", subs: ["Point-of-sale", "Inventory", "Store management", "Retail analytics"] },
  { name: "E-commerce", subs: ["Online stores", "Marketplaces", "Order management", "Headless commerce"] },
  { name: "Marketing", subs: ["MarTech", "Advertising", "SEO"] },
  { name: "Sales", subs: ["CRM", "Sales engagement", "Lead generation", "Sales intelligence"] },
  { name: "Customer Service", subs: ["Help desks", "Ticketing", "Live chat", "Contact centers"] },
  { name: "Logistics", subs: ["Transportation management", "Warehouse management", "Fleet management", "Route optimization"] },
  { name: "Travel", subs: ["Booking engines", "Hotel management", "Airline reservation systems", "Travel planning"] },
  { name: "Hospitality", subs: ["Hotel PMS", "Restaurant POS", "Reservation systems", "Guest management"] },
  { name: "Real Estate", subs: ["Property management", "Real-estate CRM", "Listing platforms", "Mortgage software"] },
  { name: "Architecture / Construction", subs: ["BIM", "CAD", "Construction project management", "Estimation"] },
  { name: "Agriculture", subs: ["Farm management", "Precision agriculture", "Crop monitoring", "Yield prediction"] },
  { name: "Energy", subs: ["Grid management", "Smart grid", "Energy trading", "EV charging"] },
  { name: "Telecom", subs: ["OSS/BSS", "Billing", "Network management", "5G core"] },
  { name: "Gaming", subs: ["Games", "Game development", "Gaming platforms"] },
  { name: "Entertainment", subs: ["Streaming platforms", "Music streaming", "Video streaming", "Media centers"] },
  { name: "Social", subs: ["Social networks", "Forums", "Communities", "Livestreaming"] },
  { name: "Creator", subs: ["Content creation", "Newsletter platforms", "Podcasting", "Creator monetization"] },
  { name: "Publishing", subs: ["Desktop publishing", "Typesetting", "E-book production", "Editorial workflow"] },
  { name: "Office Automation", subs: ["Document generation", "Mail merge", "RPA", "E-signatures"] },
  { name: "Low-code / No-code", subs: ["App builders", "Website builders", "Workflow builders", "AI app builders"] },
  { name: "Automation", subs: ["RPA", "Workflow automation", "Browser automation"] },
  { name: "Search & Retrieval", subs: ["Search engines", "Enterprise search", "Semantic search", "Vector search"] },
  { name: "Knowledge", subs: ["Wikis", "Knowledge bases", "Knowledge graphs", "Reference managers"] },
  { name: "Simulation", subs: ["Physics simulation", "Digital twins", "Flight simulators", "Business simulation"] },
  { name: "Virtualization", subs: ["Hypervisors", "Virtual machines", "Desktop virtualization", "Storage virtualization"] },
  { name: "Remote Computing", subs: ["Remote desktop", "SSH clients", "VDI", "Remote development"] },
  { name: "Storage", subs: ["File systems", "Object storage", "Backup", "Synchronization"] },
  { name: "Distributed Systems", subs: ["Cluster management", "Distributed coordination", "Distributed databases", "Message brokers"] },
  { name: "Messaging Infrastructure", subs: ["Message queues", "Event buses", "Pub/sub", "Webhooks"] },
  { name: "Middleware", subs: ["Application servers", "RPC frameworks", "API gateways", "Integration middleware"] },
  { name: "Runtime", subs: ["Language runtimes", "JavaScript runtimes", "WebAssembly runtimes", "Container runtimes"] },
  { name: "Libraries & Frameworks", subs: ["Libraries", "Frameworks"] },
  { name: "API / SDK", subs: ["SDKs", "API clients", "Platform SDKs", "AI SDKs"] },
  { name: "Integration", subs: ["iPaaS", "ETL", "API integration", "Connectors"] },
  { name: "Mobile", subs: ["Native apps", "Hybrid apps", "Progressive web apps", "Mobile games"] },
  { name: "Desktop", subs: ["Native desktop apps", "Electron apps", "Electrobun apps", "Tauri apps", "Qt apps"] },
  { name: "Web", subs: ["Websites", "Web apps", "SaaS apps", "Browser extensions"] },
  { name: "Terminal", subs: ["Shells", "Terminal emulators", "CLI tools", "TUIs"] },
  { name: "Extended Reality", subs: ["Virtual reality", "Augmented reality", "Mixed reality", "XR engines"] },
  { name: "Human-Computer Interaction", subs: ["Accessibility", "Screen readers", "Gesture recognition", "Brain-computer interfaces"] },
  { name: "Localization", subs: ["Translation management", "Machine translation", "CAT tools", "Internationalization tools"] },
  { name: "Accessibility", subs: ["Screen readers", "Magnifiers", "Speech recognition", "Captioning"] },
  { name: "Backup / Recovery", subs: ["Backup", "Snapshotting", "Disaster recovery", "File recovery"] },
  { name: "Compliance / Governance", subs: ["GRC", "Audit", "Risk management", "Regulatory compliance"] },
  { name: "Blockchain", subs: ["Blockchain nodes", "Smart contract platforms", "Wallets", "DeFi protocols"] },
  { name: "Decentralized", subs: ["Peer-to-peer systems", "Federated systems", "Distributed identity", "Web3 applications"] },
  { name: "Peer-to-Peer", subs: ["File sharing", "Communication", "Distributed computing", "P2P networking"] },
  { name: "Content Management", subs: ["CMS", "Headless CMS", "DAM", "ECM"] },
  { name: "File", subs: ["File managers", "File synchronization", "File conversion", "Compression"] },
  { name: "Digital Asset Management", subs: ["Images", "Video", "Brand assets", "Rights management"] },
  { name: "Identity", subs: ["Authentication", "Authorization", "SSO", "Directory services"] },
  { name: "Authentication", subs: ["Password authentication", "MFA", "Passwordless", "Biometrics"] },
  { name: "Cryptographic", subs: ["Encryption", "Key management", "PKI", "Digital signatures"] },
  { name: "Operating / Management Consoles", subs: ["Admin dashboards", "Control panels", "Management interfaces", "Operations consoles"] },
  { name: "Monitoring", subs: ["Infrastructure monitoring", "Application monitoring", "Security monitoring", "Uptime monitoring"] },
  { name: "Optimization", subs: ["Scheduling", "Routing", "Resource allocation", "Constraint solving"] },
  { name: "Scheduling", subs: ["Workforce scheduling", "Appointment scheduling", "Job scheduling", "Cloud workload scheduling"] },
  { name: "Workflow", subs: ["Human workflow", "Machine workflow", "Developer workflow", "Durable workflows"] },
  { name: "Document", subs: ["Editing", "Conversion", "PDF", "Document intelligence"] },
  { name: "Research", subs: ["Literature search", "Citation management", "Research notebooks", "Lab management"] },
  { name: "Information Management", subs: ["PIM", "ECM", "DAM", "Knowledge management"] },
  { name: "Personal", subs: ["Personal finance", "Fitness", "Journaling", "Life planning"] },
  { name: "Home", subs: ["Home automation", "Smart-home control", "Home security", "NAS management"] },
  { name: "Utilities", subs: ["Calculators", "Converters", "Clipboard managers", "Launchers"] },
  { name: "Emulation", subs: ["Console emulators", "CPU emulators", "OS emulators", "Compatibility layers"] },
  { name: "Compatibility", subs: ["Wine-like compatibility layers", "Translation layers", "Binary translation", "Legacy runtime compatibility"] },
  { name: "Licensing / Distribution", subs: ["App stores", "Package repositories", "License servers", "Update systems"] },
  { name: "Software Marketplaces", subs: [AGENTIC_APPS.name, "App stores", "Plugin stores", "Extension marketplaces", "Agent marketplaces"] },
  { name: "Plugin / Extension Ecosystems", subs: ["Browser extensions", "IDE extensions", "AI skills", "MCP servers"] },
  { name: "Software Factories", subs: ["Code generation systems", "AI software factories", "Specification-driven development", "Multi-agent development systems"] },
  { name: "Self-modifying / Adaptive", subs: ["Self-updating applications", "Plugin-generating systems", "Generative UI", "Self-healing software"] },
  { name: "Autonomous", subs: ["Autonomous agents", "Autonomous vehicles", "Trading bots", "Self-healing systems"] },
  { name: "Meta-software", subs: ["Compilers", "AI coding agents", "Software factories", "DSLs"] },
];

function subcategoryOf(name: string): Subcategory {
  const detail = DETAILS.find((d) => d.name === name);
  return detail ? { name, slug: detail.slug, detail } : { name, slug: slugify(name) };
}

export const categories = categoriesRaw.map((c) => ({ slug: slugify(c.name), name: c.name, subs: c.subs.map(subcategoryOf) }));

export const docGroups = [
  { slug: "whats-new", title: "What's new", items: ["Shared box answers and terminals fit everyone", "Watchers keep secrets private", "Control Center 0.2.43", "Faster first page", "Open in Control Center from the Blends store", "Continue in the cloud while the agent works", "ACRYL BLENDS REGISTRY"] },
  { slug: "getting-started", title: "Getting Started", items: ["What is ACRYL Blends", "Install", "Create your first app", "Let the agent build a plugin", "Add plugins", "Lock, save and ship"] },
  { slug: "framework", title: "Framework", items: ["CLI reference", "Templates", "The plugin library", "The ACRYL framework", "The app manifest", "The Blend registry", "Extending a running app", "Examples and demos", "Release notes 1.1.0", "Release notes 1.0.10", "Release notes 1.0.9", "Release notes 1.0.8", "Release notes 1.0.7", "Release notes 1.0.6", "Release notes 1.0.5", "Release notes 1.0.4", "Release notes 1.0.3", "Release notes 1.0.2", "Release notes 1.0.1", "Release notes 1.0.0", "Release notes 0.11.0", "Release notes 0.10.0", "Release notes 0.9.2", "Release notes 0.9.1", "Release notes 0.9.0", "Release notes 0.8.1", "Release notes 0.8.0", "Release notes 0.7.8", "Release notes 0.7.7", "Release notes 0.7.6", "Release notes 0.7.5", "Release notes 0.7.4", "Release notes 0.7.3", "Release notes 0.7.2", "Release notes 0.7.1", "Release notes 0.7.0", "Release notes 0.6.1", "Release notes 0.5.0", "Release notes 0.4.1", "Release notes 0.4.0", "Release notes 0.3.0"] },
  { slug: "core-concepts", title: "Core Concepts", items: ["Cordis plugins: the atom", "Blends: the composed instance", "The two registries", "The blank canvas", "ACRYL as a maxed-out Blend"] },
  { slug: "building-blocks", title: "Building Blocks", items: ["Generate a plugin from template", "Package identity convention", "Six-part mini-design", "Writing cordis.patch.yml", "Testing in isolation"] },
  { slug: "in-instance-authoring", title: "In-Instance Authoring", items: ["Hot-reload authoring", "Graduating a local plugin", "The acryl-package keyword", "Differentiation Engine"] },
  { slug: "building-and-publishing", title: "Build & Publish", items: ["The Blend YAML format", "Compose from plugins", "Categorize a Blend", "Publish to acrylblends", "Version and update"] },
  { slug: "nesting-and-composition", title: "Nesting & Composition", items: ["Grouping plugins into larger units"] },
  { slug: "private-and-enterprise", title: "Private & Enterprise", items: ["Self-hosted registries", "Private team catalogs", "Enterprise-only Blends"] },
  { slug: "resources", title: "Resources", items: ["CLI reference", "Examples", "FAQ", "Troubleshooting"] },
];
