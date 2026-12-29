// Search providers registered by apps for the Commonplace bar (os.registerSearch).
//   os.registerSearch({ id: 'almanac', label: 'Events', search: async (q) => [{ label, sub, icon, run }] }) -> unregister()
export const providers = new Map();

export function registerSearch(provider) {
  if (!provider || typeof provider.search !== 'function') throw new Error('A search provider needs a search(query) function.');
  const id = String(provider.id || provider.label || `p${providers.size + 1}`);
  const entry = { label: String(provider.label || id), search: provider.search };
  providers.set(id, entry);
  return () => {
    if (providers.get(id) === entry) providers.delete(id);
  };
}
