// The AI services and models you can pick. The first model of each is the recommended one.
// Each model is [id, name, what sets it apart, is it an older one].
const SERVICES = {
  anthropic: {
    label: 'Claude',
    key: /^sk-ant-/,
    keyPage: 'https://platform.claude.com/settings/keys',
    models: [
      ['claude-opus-5-6', 'Opus 5.6'],
      ['claude-sonnet-5-6', 'Sonnet 5.6', 'half the price'],
      ['claude-haiku-5-5', 'Haiku 5.5', 'lowest price'],
      ['claude-fable-5-2', 'Fable 5.2', 'most capable, double the price'],
      ...[
        ['claude-opus-5-5', 'Opus 5.5'],
        ['claude-sonnet-5-5', 'Sonnet 5.5'],
        ['claude-fable-5-1', 'Fable 5.1'],
        ['claude-fable-5', 'Fable 5'],
        ['claude-opus-5', 'Opus 5'],
        ['claude-sonnet-5', 'Sonnet 5'],
        ['claude-opus-4-8', 'Opus 4.8'],
        ['claude-opus-4-7', 'Opus 4.7'],
        ['claude-opus-4-6', 'Opus 4.6'],
        ['claude-sonnet-4-6', 'Sonnet 4.6'],
        ['claude-haiku-4-5', 'Haiku 4.5']
      ].map(([id, name]) => [id, name, '', true])
    ]
  },
  gemini: {
    label: 'Gemini',
    key: /^(AIza|AQ\.)/,
    keyPage: 'https://aistudio.google.com/apikey',
    models: [
      ['gemini-4-hydrogen', 'Gemini 4 Hydrogen'],
      ['gemini-helium', 'Gemini Helium', 'newest'],
      ['gemini-4-neon', 'Gemini 4 Neon', 'double the price'],
      ['gemini-4-carbon', 'Gemini 4 Carbon', 'higher price'],
      ['gemini-4-argon', 'Gemini 4 Argon', 'higher price']
    ]
  },
  openai: {
    label: 'OpenAI',
    key: /^sk-/,
    keyPage: 'https://platform.openai.com/api-keys',
    models: [
      ['gpt-6.2-sol', 'GPT-6.2 Sol'],
      ['gpt-6.1-terra', 'GPT-6.1 Terra', 'half the price'],
      ['gpt-6-luna', 'GPT-6 Luna', 'lowest price'],
      ['gpt-6.3-astra', 'GPT-6.3 Astra', 'most capable, higher price'],
      ['gpt-6.2-astra', 'GPT-6.2 Astra', '', true],
      ['gpt-6.1-sol', 'GPT-6.1 Sol', '', true]
    ]
  }
};

export const PROVIDERS = Object.entries(SERVICES).map(([id, s]) => ({
  id,
  label: s.label,
  keyPage: s.keyPage,
  models: s.models.map(([model, name, about = '', older = false]) => ({ id: model, name, about, older }))
}));

/** Guess the service from the shape of the key, so people only have to paste it. */
export const providerForKey = (key) => Object.keys(SERVICES).find((id) => SERVICES[id].key.test(key.trim())) ?? null;
