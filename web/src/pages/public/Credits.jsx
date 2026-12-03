// /credits (D77): who took the photographs the shop shows, with their licences. Most licences
// ask for this credit; the same list is in docs/IMAGE_CREDITS.md.
import { LICENCE_LINKS, PHOTO_CREDITS } from '../../content/credits.js';

export default function Credits() {
  const link = 'text-brand underline-offset-2 hover:underline';
  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="font-display text-page text-ink">Photo credits</h1>
      <p className="max-w-2xl text-muted">
        The fruit photographs are free-licence pictures by the people below. We removed their
        backgrounds and resized them for the shop. The fonts are Gloock and Figtree, under the SIL
        Open Font Licence.
      </p>
      <div className="overflow-x-auto rounded-card bg-surface shadow-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink/10 text-ink">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">
                Used for
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Photograph
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                By
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Licence
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {PHOTO_CREDITS.map((c) => (
              <tr key={c.fruit}>
                <td className="px-4 py-3 text-ink">{c.fruit}</td>
                <td className="px-4 py-3">
                  <a href={c.page} target="_blank" rel="noreferrer" className={link}>
                    {c.title}
                  </a>
                </td>
                <td className="px-4 py-3 text-muted">{c.author}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <a
                    href={LICENCE_LINKS[c.licence]}
                    target="_blank"
                    rel="noreferrer"
                    className={link}
                  >
                    {c.licence}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
