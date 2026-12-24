export function describeRunError(message: string): string {
  if (/RESOURCE_EXHAUSTED|\b429\b|rate limit|quota/i.test(message)) {
    return 'The model is rate limited. Wait a minute, then send your message again.'
  }
  if (/PERMISSION_DENIED|UNAUTHENTICATED|API key|\b40[13]\b/i.test(message)) {
    return 'The model provider refused the API key. Check the key and project in .env.'
  }
  return 'The assistant could not reply. Nothing new was saved. Please try again.'
}
