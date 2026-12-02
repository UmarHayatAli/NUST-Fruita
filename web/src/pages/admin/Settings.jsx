// /admin/settings (F53, spec 12.2): an input for each setting, the store open switch, the
// featured fruits, and a link to see the landing page. Each field is saved on its own.
import { MAX_FEATURED, SETTING_SCHEMAS } from '@fruita/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { getAdminProducts, getSettings, saveFeatured, saveSetting } from '../../api/admin.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Input, Textarea } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Toggle } from '../../components/ui/Toggle.jsx';

const FIELDS = [
  { key: 'hero_title', label: 'Title' },
  { key: 'hero_subtitle', label: 'Subtitle', Field: Textarea, rows: 2 },
  { key: 'banner_text', label: 'Banner (may be empty)' },
  { key: 'support_whatsapp', label: 'Support WhatsApp', hint: 'Shown to riders and customers.' },
  {
    key: 'default_slot_capacity',
    label: 'Default slot capacity',
    hint: 'Orders per delivery slot, for new slots.',
  },
  {
    key: 'badge_fresh_product_ids',
    label: 'Fresh badge products',
    hint: 'Product numbers, e.g. 5,6,23. The badge is optional and not shown in the shop yet.',
  },
];

// All products, page by page (the API gives at most 100 at a time).
async function getAllProducts() {
  const all = [];
  for (let page = 1; ; page += 1) {
    const { data, total } = await getAdminProducts({ page, page_size: 100 });
    all.push(...data);
    if (data.length === 0 || all.length >= total) return all;
  }
}

function useSaveSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value }) => saveSetting(key, value),
    onSuccess: (saved) => {
      queryClient.setQueryData(['admin', 'settings'], (list) =>
        list?.map((s) => (s.setting_key === saved.setting_key ? saved : s))
      );
      queryClient.invalidateQueries({ queryKey: ['catalog', 'settings'] });
    },
  });
}

export default function Settings() {
  const settings = useQuery({ queryKey: ['admin', 'settings'], queryFn: getSettings });
  const products = useQuery({ queryKey: ['admin', 'products', 'all'], queryFn: getAllProducts });

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold text-ink">Landing page</h1>
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 font-medium text-brand hover:underline"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" /> See the landing page
        </a>
      </div>

      {settings.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : settings.isError ? (
        <Alert>{settings.error.message}</Alert>
      ) : (
        <>
          <StoreOpen setting={settings.data.find((s) => s.setting_key === 'store_open')} />
          <Card className="space-y-5">
            {FIELDS.map(({ key, ...field }) => (
              <SettingField
                key={key}
                name={key}
                {...field}
                setting={settings.data.find((s) => s.setting_key === key)}
              />
            ))}
          </Card>
        </>
      )}

      {products.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : products.isError ? (
        <Alert>{products.error.message}</Alert>
      ) : (
        <Featured products={products.data} />
      )}
    </div>
  );
}

function StoreOpen({ setting }) {
  const save = useSaveSetting();
  const open = setting?.setting_value !== 'false';
  return (
    <Card className="space-y-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-ink">Store open</p>
          <p className="text-sm text-muted">
            {open ? 'Customers can place orders.' : 'Ordering is paused.'}
          </p>
        </div>
        <Toggle
          checked={open}
          label="Store open"
          disabled={save.isPending}
          onChange={(value) => save.mutate({ key: 'store_open', value: String(value) })}
        />
      </div>
      <Alert>{save.error?.message}</Alert>
    </Card>
  );
}

function SettingField({ name, label, hint, rows, Field = Input, setting }) {
  const saved = setting?.setting_value ?? '';
  const [value, setValue] = useState(saved);
  const [error, setError] = useState(null);
  const save = useSaveSetting();

  function submit(e) {
    e.preventDefault();
    const parsed = SETTING_SCHEMAS[name].safeParse(value);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setError(null);
    return save.mutate(
      { key: name, value: parsed.data },
      { onSuccess: (s) => setValue(s.setting_value) }
    );
  }
  return (
    <form onSubmit={submit} aria-label={label} noValidate className="space-y-2">
      <Field
        label={label}
        hint={hint}
        {...(rows && { rows })}
        value={value}
        error={error ?? save.error?.message}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
          save.reset();
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          variant="secondary"
          disabled={value === saved}
          loading={save.isPending}
        >
          Save
        </Button>
        {save.isSuccess && (
          <span role="status" className="text-sm text-success">
            Saved.
          </span>
        )}
        {setting?.updated_by_name && (
          <span className="text-xs text-muted">Last changed by {setting.updated_by_name}</span>
        )}
      </div>
    </form>
  );
}

function Featured({ products }) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState(
    () => new Set(products.filter((p) => p.is_featured).map((p) => p.product_id))
  );
  const save = useMutation({
    mutationFn: () => saveFeatured([...chosen]),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
    },
  });
  function toggle(id) {
    save.reset();
    setChosen((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  const tooMany = chosen.size > MAX_FEATURED;
  return (
    <Card className="space-y-4">
      <fieldset className="space-y-3">
        <legend className="font-heading text-lg font-bold text-ink">
          Featured fruits ({chosen.size} of at most {MAX_FEATURED})
        </legend>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {products.map((p) => (
            <label key={p.product_id} className="flex min-h-11 items-center gap-2 text-ink">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={chosen.has(p.product_id)}
                onChange={() => toggle(p.product_id)}
              />
              {p.product_name}
              {!p.is_active && <span className="text-sm text-muted">(hidden)</span>}
            </label>
          ))}
        </div>
      </fieldset>
      {tooMany && <Alert>Choose at most {MAX_FEATURED} fruits.</Alert>}
      <Alert>{save.error?.message}</Alert>
      {save.isSuccess && <Alert type="success">Featured fruits saved.</Alert>}
      <Button disabled={tooMany} loading={save.isPending} onClick={() => save.mutate()}>
        Save featured fruits
      </Button>
    </Card>
  );
}
