import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

// Le script est donné tel quel à Supabase : aucune base n'est disponible ici, on en vérifie la forme.
const sql = readFileSync(new URL('../../supabase/schema.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');

describe('script SQL de la synchro', () => {
  it('se relance sans erreur : rien n\'est créé ni ajouté sans vérifier d\'abord', () => {
    expect(sql).toMatch(/create table if not exists public\.shiny_data/);
    const created = [...sql.matchAll(/create policy ("[^"]+")/g)].map(m => m[1]);
    const dropped = [...sql.matchAll(/drop policy if exists ("[^"]+")/g)].map(m => m[1]);
    expect(created).toHaveLength(4);
    expect(dropped).toEqual(created);
    expect(sql).toMatch(/if not exists \(\s*select 1 from pg_publication_tables[^;]*tablename = 'shiny_data'\s*\) then\s*alter publication supabase_realtime add table public\.shiny_data;/);
    expect(sql.match(/alter publication/g)).toHaveLength(1);
  });

  it('ouvre la table aux comptes connectés, chacun à sa seule ligne', () => {
    expect(sql).toMatch(/grant select, insert, update, delete on public\.shiny_data to authenticated;/);
    expect(sql).not.toMatch(/to anon/);
    expect(sql).toMatch(/enable row level security/);
    const rules = sql.match(/create policy[^;]+;/g);
    for (const rule of rules) expect(rule).toContain('auth.uid() = user_id');
  });
});
