/**
 * Curate Patterns — shared curation logic for the Task Thread Patterns module.
 *
 * Pure functions (no I/O) so they can be unit-tested with jest. The CLI
 * entry point lives in ./index.js.
 *
 * Source: danielmiessler/fabric data/patterns (MIT). Each pattern dir has
 * system.md (the prompt template) and user.md (the input slot, usually empty).
 */

'use strict';

const CATEGORIES = [
  'Summarize',
  'Research',
  'Writing',
  'Study',
  'Analysis',
  'Creativity',
  'Productivity',
];

/**
 * Patterns excluded from the consumer knowledge app. Dev/ops-oriented,
 * near-duplicate variants, or clearly not consumer-knowledge content.
 * (Manual judgment pass over all 266 fabric patterns, 2026-10-07.)
 */
const EXCLUDED = new Set(
  [
    // ── dev / ops / security tooling ──────────────────────────────
    'agility_story',
    'analyze_cfp_submission',
    'analyze_discord_structure',
    'analyze_email_headers',
    'analyze_incident',
    'analyze_logs',
    'analyze_malware',
    'analyze_terraform_plan',
    'analyze_threat_report',
    'analyze_threat_report_cmds',
    'analyze_threat_report_trends',
    'apply_ul_tags',
    'ask_secure_by_design_questions',
    'ask_uncle_duke',
    'audit_consent',
    'audit_transparency',
    'chinese_code_review',
    'chinese_contract_review',
    'coding_master',
    'create_bd_issue',
    'create_coding_feature',
    'create_coding_project',
    'create_command',
    'create_cyber_summary',
    'create_design_document',
    'create_design_system',
    'create_git_diff_commit',
    'create_investigation_visualization',
    'create_loe_document',
    'create_mermaid_visualization_for_github',
    'create_network_threat_landscape',
    'create_prd',
    'create_report_finding',
    'create_security_update',
    'create_sigma_rules',
    'create_stride_threat_model',
    'create_threat_scenarios',
    'create_ttrc_graph',
    'create_ttrc_narrative',
    'create_upgrade_pack',
    'create_user_story',
    'export_data_as_csv',
    'explain_code',
    'explain_docs',
    'explain_project',
    'extract_ctf_writeup',
    'extract_domains',
    'extract_mcp_servers',
    'extract_poc',
    'generate_code_rules',
    'generate_frontmatter',
    'greybeard_secure_prompt_engineer',
    'identify_job_stories',
    'improve_prompt',
    'improve_report_finding',
    'judge_output',
    'md_callout',
    'official_pattern_template',
    'recommend_pipeline_upgrades',
    'refine_design_document',
    'review_code',
    'review_design',
    'sanitize_broken_html_to_markdown',
    'suggest_gt_command',
    'suggest_openclaw_pattern',
    'suggest_pattern',
    'summarize_git_changes',
    'summarize_git_diff',
    'summarize_prompt',
    'summarize_pull-requests',
    't_threat_model_plans',
    'write_hackerone_report',
    'write_latex',
    'write_nuclei_template_rule',
    'write_pull-request',
    'write_semgrep_rule',
    // ── not consumer-knowledge content ────────────────────────────
    'ai', // generic Q&A persona, not a content pattern
    'analyze_candidates', // HR hiring workflow
    'analyze_military_strategy', // niche military
    'create_hormozi_offer', // sales-copy marketing
    'create_npc', // tabletop gaming
    'create_pattern', // meta: builds fabric patterns
    'create_rpg_summary', // tabletop gaming
    'create_show_intro', // show-production tooling
    'create_video_chapters', // creator production tooling
    'extract_affiliate_products', // creator monetization
    'extract_algorithm_update_recommendations', // SEO ops
    'extract_alpha', // trading slang, niche finance
    'extract_bd_ideas', // business-dev ops
    'extract_latest_video',
    'extract_sponsors',
    'extract_video_commerce_entities',
    'extract_videoid',
    'find_female_life_partner', // dating advice
    'get_wow_per_minute', // gaming metric
    'heal_person', // health advice
    'judge_ultimate_law', // meme-specific
    'prepare_7s_strategy', // enterprise consulting
    'provide_guidance', // all-knowing psychiatrist persona
    'raw_query', // generic passthrough
    'rate_ai_response',
    'rate_ai_result',
    'recommend_artists',
    'recommend_talkpanel_topics',
    'recommend_yoga_practice',
    'summarize_rpg_session', // tabletop gaming
    'ultimate_law_safety',
    // ── near-duplicate / low-value variants ───────────────────────
    'analyze_answers', // generic PhD Q&A persona
    'analyze_bill_short', // dupe of analyze_bill
    'analyze_paper_simple', // dupe of analyze_paper
    'analyze_prose_json', // dupe of analyze_prose
    'analyze_prose_pinker', // dupe of analyze_prose
    'chinese_poetry_analysis', // niche language-specific
    'concall_summary', // dupe of summarize_meeting
    'create_aphorisms', // retrieves existing aphorisms; low value
    'create_diy',
    'create_excalidraw_visualization', // needs external Excalidraw tool
    'create_golden_rules',
    'create_keynote', // dupe of create_slides
    'create_story_about_person', // dupe of create_story_about_people_interaction
    'create_tags',
    'extract_business_ideas',
    'extract_all_quotes', // narrow: founder quotes only
    'extract_characters',
    'extract_core_message', // dupe of extract_main_idea
    'extract_ethical_framework',
    'extract_extraordinary_claims',
    'extract_insights_dm', // variant of extract_insights
    'extract_jokes',
    'extract_main_activities',
    'extract_most_redeeming_thing',
    'extract_primary_problem', // overlaps extract_primary_solution
    'extract_product_features',
    'extract_skills',
    'extract_song_meaning',
    'extract_wisdom_agents', // variant of extract_wisdom
    'extract_wisdom_dm', // variant of extract_wisdom
    'extract_wisdom_nometa', // variant of extract_wisdom
    'find_hidden_message', // puzzle gimmick
    'model_as_sherlock_freud', // gimmick persona
    'predict_person_actions', // gimmick
    'rate_content', // dupe of label_and_rate
    'summarize_board_meeting', // dupe of summarize_meeting
    'summarize_micro', // dupe of create_micro_summary
    // ── coach-specific series (niche, variable quality) ────────────
    't_analyze_challenge_handling',
    't_check_dunning_kruger',
    't_check_metrics',
    't_create_h3_career',
    't_create_opening_sentences',
    't_describe_life_outlook',
    't_extract_intro_sentences',
    't_extract_panel_topics',
    't_find_blindspots',
    't_find_negative_thinking',
    't_find_neglected_goals',
    't_give_encouragement',
    't_red_team_thinking',
    't_visualize_mission_goals_projects',
    't_year_in_review',
    // ── niche academic frameworks ─────────────────────────────────
    'identify_dsrp_distinctions',
    'identify_dsrp_perspectives',
    'identify_dsrp_relationships',
    'identify_dsrp_systems',
    // ── business-ops analysis (not consumer) ───────────────────────
    'analyze_monetization_opportunities',
    'create_ai_jobs_analysis',
  ].map(s => s),
);

/**
 * ~15 free-tier patterns: the most broadly appealing, everyday workflows.
 * Everything else is Pro-gated (M4 wires real billing; see PatternStore).
 */
const FREE_PATTERN_IDS = new Set([
  'summarize',
  'create_summary',
  'create_micro_summary',
  'create_5_sentence_summary',
  'youtube_summary',
  'summarize_meeting',
  'extract_wisdom',
  'extract_ideas',
  'extract_insights',
  'create_flash_cards',
  'to_flashcards',
  'create_reading_plan',
  'improve_writing',
  'translate',
  'fix_typos',
]);

/** Explicit category overrides (checked before the keyword rules). */
const CATEGORY_OVERRIDES = {
  analyze_bill: 'Research',
  analyze_bill_short: 'Research',
  summarize_legislation: 'Summarize',
  analyze_patent: 'Research',
  analyze_tech_impact: 'Research',
  analyze_paper: 'Study',
  analyze_paper_simple: 'Study',
  summarize_paper: 'Study',
  analyze_spiritual_text: 'Study',
  chinese_poetry_analysis: 'Study',
  create_academic_paper: 'Writing',
  improve_academic_writing: 'Writing',
  summarize_lecture: 'Summarize',
  dialog_with_socrates: 'Study',
  explain_terms_and_conditions: 'Productivity',
  answer_interview_question: 'Productivity',
  analyze_interviewer_techniques: 'Productivity',
  transcribe_minutes: 'Productivity',
  extract_recipe: 'Productivity',
  extract_instructions: 'Productivity',
  eisenhower_matrix: 'Productivity',
  create_formal_email: 'Writing',
  enrich_blog_post: 'Writing',
  create_newsletter_entry: 'Writing',
  summarize_newsletter: 'Summarize',
  youtube_summary: 'Summarize',
  chinese_article_summary: 'Summarize',
  create_quiz: 'Study',
  to_flashcards: 'Study',
  create_flash_cards: 'Study',
  create_mnemonic_phrases: 'Study',
  create_reading_plan: 'Study',
  create_conceptmap: 'Study',
  explain_math: 'Study',
  explain_terms: 'Study',
  capture_thinkers_work: 'Study',
  find_logical_fallacies: 'Study',
  analyze_debate: 'Analysis',
  summarize_debate: 'Summarize',
  check_agreement: 'Analysis',
  check_falsifiability: 'Analysis',
  compare_and_contrast: 'Analysis',
  detect_mind_virus: 'Analysis',
  detect_silent_victims: 'Analysis',
  label_and_rate: 'Analysis',
  rate_content: 'Analysis',
  rate_value: 'Analysis',
  lens_deconstructive: 'Analysis',
  lens_rhetorical: 'Analysis',
  lens_stoic: 'Analysis',
  create_prediction_block: 'Analysis',
  extract_predictions: 'Analysis',
  extract_patterns: 'Analysis',
  create_graph_from_input: 'Analysis',
  create_better_frame: 'Creativity',
  create_idea_compass: 'Creativity',
  create_aphorisms: 'Creativity',
  create_art_prompt: 'Creativity',
  create_logo: 'Creativity',
  create_story_about_people_interaction: 'Creativity',
  create_story_explanation: 'Creativity',
  create_visualization: 'Creativity',
  create_markmap_visualization: 'Creativity',
  create_mermaid_visualization: 'Creativity',
  tweet: 'Writing',
  humanize: 'Writing',
  write_essay: 'Writing',
  write_essay_pg: 'Writing',
  write_micro_essay: 'Writing',
  create_recursive_outline: 'Writing',
  create_slides: 'Writing',
  clean_text: 'Productivity',
  fix_typos: 'Productivity',
  convert_to_markdown: 'Productivity',
  translate: 'Productivity',
  chinese_news_translate: 'Productivity',
};

/** Ordered keyword rules: first match wins. */
const CATEGORY_RULES = [
  [
    /^summarize|^create_summary|^create_micro_summary|^create_5_sentence_summary|^youtube_summary|^chinese_article_summary/,
    'Summarize',
  ],
  [
    /flash|quiz|mnemonic|reading_plan|academic|paper|lecture|learn|socratic|capture_thinkers|poetry/,
    'Study',
  ],
  [/^analyze_bill|^analyze_patent|legislation/, 'Research'],
  [
    /^write|^essay|email|newsletter|blog|tweet|^humanize|improve_writing|outline|slides/,
    'Writing',
  ],
  [
    /^create_(art|logo|story|idea|aphorism|conceptmap|graph|visual|mermaid|markmap)|dialog_with_socrates|better_frame/,
    'Creativity',
  ],
  [
    /^analyze|^extract|^rate|^label|^lens|^check|^detect|^compare|^find_logical|^create_(prediction|graph)/,
    'Analysis',
  ],
];

/** Talent name suggestions, checked against the registered talent registry. */
const TALENT_WEB_SEARCH_RE =
  /\b(news|current events|current affairs|bill|legislation|market|research|latest|web|online)\b/i;
const TALENT_READ_URL_RE =
  /\b(url|webpage|website|youtube|video|article|web page)\b/i;

function isExcluded(dirName, systemMd) {
  if (EXCLUDED.has(dirName)) {
    return true;
  }
  // Belt-and-suspenders: empty or missing system prompt is never shippable.
  if (!systemMd || !systemMd.trim()) {
    return true;
  }
  return false;
}

function humanizeName(dirName) {
  return dirName
    .split('_')
    .map(part => {
      // Keep things like "5_sentence" readable: "5 Sentence".
      if (/^\d/.test(part)) {
        return part;
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

/**
 * Rebrand fabric-specific mentions to neutral wording. Deterministic.
 */
function rebrand(text) {
  return text
    .replace(/\bFabric\b/g, 'pattern library')
    .replace(/\bfabric\b/g, 'pattern library');
}

/**
 * Derive a 1–2 line description from the IDENTITY section (or the first
 * meaningful lines) of system.md.
 */
function deriveDescription(systemMd) {
  const lines = systemMd.split('\n');
  let inIdentity = false;
  const collected = [];
  // Section titles look like "# IDENTITY and PURPOSE", "IDENTITY and GOAL:",
  // or "STEPS:" — match with or without the markdown header prefix.
  const isIdentityHeader = line => /^(#+\s*)?IDENTITY\b/i.test(line);
  const isSectionHeader = line =>
    /^#+\s/.test(line) || /^[A-Z][A-Z0-9 ,/&()'’-]+:?$/.test(line);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!inIdentity && isIdentityHeader(line)) {
      inIdentity = true;
      continue;
    }
    if (inIdentity && isSectionHeader(line)) {
      break; // next section — stop
    }
    if (inIdentity && line && !line.startsWith('//')) {
      collected.push(line);
      if (collected.join(' ').length > 220) {
        break;
      }
    }
  }
  let text = collected.join(' ');
  if (!text) {
    // Fallback: first non-empty, non-heading, non-comment lines.
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line && !line.startsWith('#') && !line.startsWith('//')) {
        text = line;
        break;
      }
    }
  }
  text = rebrand(text).replace(/\s+/g, ' ').trim();
  // Cap at ~200 chars on a word boundary.
  if (text.length > 200) {
    const cut = text.slice(0, 197);
    text = cut.slice(0, cut.lastIndexOf(' ')) + '…';
  }
  return text || 'A reusable prompt pattern for working with your content.';
}

function categorize(dirName) {
  if (CATEGORY_OVERRIDES[dirName]) {
    return CATEGORY_OVERRIDES[dirName];
  }
  for (const [re, category] of CATEGORY_RULES) {
    if (re.test(dirName)) {
      return category;
    }
  }
  return 'Productivity';
}

function suggestTalents(dirName, systemMd, category) {
  const talents = [];
  const haystack = `${dirName} ${systemMd.slice(0, 2000)}`;
  const isResearch =
    category === 'Research' || TALENT_WEB_SEARCH_RE.test(haystack);
  const isUrlAnalysis = TALENT_READ_URL_RE.test(haystack);
  if (isResearch) {
    talents.push('web_search');
  }
  if (isUrlAnalysis) {
    talents.push('read_url');
  }
  return talents;
}

function buildEntry(dirName, systemMd, userMd) {
  const category = categorize(dirName);
  return {
    id: dirName, // fabric dir names are already kebab/underscore-safe ids
    name: humanizeName(dirName),
    description: deriveDescription(systemMd),
    category,
    systemPrompt: rebrand(systemMd.trim()),
    userTemplate: (userMd || '').trim(),
    suggestedTalents: suggestTalents(dirName, systemMd, category),
    isFree: FREE_PATTERN_IDS.has(dirName),
  };
}

const ENTRY_SCHEMA = {
  id: 'string',
  name: 'string',
  description: 'string',
  category: 'string',
  systemPrompt: 'string',
  userTemplate: 'string',
  suggestedTalents: 'array',
  isFree: 'boolean',
};

/**
 * Validate a curated entry against the output schema. Returns an array of
 * error strings (empty = valid).
 */
function validateEntry(entry) {
  const errors = [];
  for (const [key, type] of Object.entries(ENTRY_SCHEMA)) {
    const value = entry[key];
    if (value === undefined || value === null) {
      errors.push(`missing field: ${key}`);
      continue;
    }
    const actual = Array.isArray(value) ? 'array' : typeof value;
    if (actual !== type) {
      errors.push(`field ${key}: expected ${type}, got ${actual}`);
    }
  }
  if (entry.id && !/^[a-z0-9][a-z0-9_]*$/.test(entry.id)) {
    errors.push(`id not kebab/underscore-safe: ${entry.id}`);
  }
  if (entry.category && !CATEGORIES.includes(entry.category)) {
    errors.push(`unknown category: ${entry.category}`);
  }
  if (entry.systemPrompt !== undefined && !entry.systemPrompt.trim()) {
    errors.push('systemPrompt is empty');
  }
  if (entry.description !== undefined && !entry.description.trim()) {
    errors.push('description is empty');
  }
  if (
    Array.isArray(entry.suggestedTalents) &&
    entry.suggestedTalents.some(t => typeof t !== 'string')
  ) {
    errors.push('suggestedTalents must be string[]');
  }
  return errors;
}

module.exports = {
  CATEGORIES,
  EXCLUDED,
  FREE_PATTERN_IDS,
  CATEGORY_OVERRIDES,
  isExcluded,
  humanizeName,
  rebrand,
  deriveDescription,
  categorize,
  suggestTalents,
  buildEntry,
  validateEntry,
};
