// /admin/products/new and /admin/products/:id (F41, spec 12.2): the product form with a
// picture preview. The same zod schema as the API checks the form (shared/). When editing,
// only the fields that were changed are sent. The edit page also has the stock controls.
import { productCreateSchema, UNITS } from '@fruita/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, PackageX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  createProduct,
  getAdminCategories,
  getAdminProduct,
  updateProduct,
  uploadProductImage,
} from '../../api/admin.js';
import { categoryOptions } from '../../components/admin/categoryOptions.js';
import { ImageUpload } from '../../components/admin/ImageUpload.jsx';
import { StockEditor } from '../../components/admin/StockEditor.jsx';
import { unitLabel } from '../../components/catalog/format.js';
import { applyServerError } from '../../components/formErrors.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

const FIELDS = [
  'product_name',
  'category_id',
  'unit',
  'price',
  'stock_qty',
  'low_stock_threshold',
  'description',
  'health_tip',
  'origin',
  'is_featured',
  'is_active',
];

const EMPTY = {
  product_name: '',
  category_id: '',
  unit: 'KG',
  price: '',
  stock_qty: '0',
  low_stock_threshold: '10',
  description: '',
  health_tip: '',
  origin: '',
  is_featured: false,
  is_active: true,
};

// The form shows numbers as text and empty text instead of null.
const toFormValues = (p) => ({
  product_name: p.product_name,
  category_id: String(p.category_id),
  unit: p.unit,
  price: String(Number(p.price)),
  low_stock_threshold: String(p.low_stock_threshold),
  description: p.description ?? '',
  health_tip: p.health_tip ?? '',
  origin: p.origin ?? '',
  is_featured: p.is_featured,
  is_active: p.is_active,
});

const editSchema = productCreateSchema.omit({ stock_qty: true });

export default function ProductForm() {
  const { id } = useParams();
  const isNew = id === undefined;
  const validId = isNew || /^\d+$/.test(id);
  const product = useQuery({
    queryKey: ['admin', 'product', id],
    queryFn: () => getAdminProduct(id),
    enabled: !isNew && validId,
    retry: (count, err) => err.status !== 404 && count < 2,
  });

  if (!validId || product.error?.status === 404) {
    return (
      <EmptyState
        icon={PackageX}
        title="Product not found"
        action={
          <Link to="/admin/products" className="font-medium text-brand hover:underline">
            Back to products
          </Link>
        }
      />
    );
  }
  if (!isNew && product.isPending) {
    return (
      <div className="max-w-3xl space-y-4" role="status" aria-label="Loading product">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (!isNew && product.isError) return <Alert>{product.error.message}</Alert>;

  // key: a fresh form for each product
  return <Form key={id ?? 'new'} product={isNew ? null : product.data} />;
}

function Form({ product }) {
  const isNew = !product;
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const categories = useQuery({ queryKey: ['admin', 'categories'], queryFn: getAdminCategories });
  const [file, setFile] = useState(null);
  const [imageError, setImageError] = useState('');
  const [formError, setFormError] = useState(null);
  const [notice, setNotice] = useState(location.state?.notice ?? null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm({
    resolver: zodResolver(isNew ? productCreateSchema : editSchema),
    defaultValues: isNew ? EMPTY : toFormValues(product),
  });

  // The notice from "created" is shown once; clear it from the history entry.
  useEffect(() => {
    if (location.state?.notice) navigate(location.pathname, { replace: true, state: null });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = (saved) => {
    queryClient.setQueryData(['admin', 'product', String(saved.product_id)], saved);
    queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    queryClient.invalidateQueries({ queryKey: ['catalog'] });
  };

  async function savePicture(productId) {
    if (!file) return null;
    try {
      const saved = await uploadProductImage(productId, file);
      setFile(null);
      return saved;
    } catch (err) {
      setImageError(err.message);
      throw err;
    }
  }

  const onSubmit = async (values) => {
    setFormError(null);
    setNotice(null);
    setImageError('');
    try {
      if (isNew) {
        const created = await createProduct(values);
        refresh(created);
        let message = `${created.product_name} was added to the shop.`;
        try {
          const withPicture = await savePicture(created.product_id);
          if (withPicture) refresh(withPicture);
        } catch (err) {
          message = `${created.product_name} was created, but the picture was not saved: ${err.message}`;
        }
        navigate(`/admin/products/${created.product_id}`, { state: { notice: message } });
        return;
      }

      const changed = Object.keys(dirtyFields).filter((name) => FIELDS.includes(name));
      if (changed.length === 0 && !file) {
        setNotice('Nothing to save: no field was changed.');
        return;
      }
      let saved = product;
      if (changed.length > 0) {
        saved = await updateProduct(
          product.product_id,
          Object.fromEntries(changed.map((name) => [name, values[name]]))
        );
      }
      saved = (await savePicture(product.product_id)) ?? saved;
      refresh(saved);
      reset(toFormValues(saved));
      setNotice('Saved.');
    } catch (err) {
      if (err.details?.field === 'image') return; // shown under the picture
      setFormError(applyServerError(err, setError, FIELDS));
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <Link
        to="/admin/products"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All products
      </Link>
      <h1 className="font-heading text-3xl font-bold text-ink">
        {isNew ? 'New product' : product.product_name}
      </h1>
      {notice && <Alert type="success">{notice}</Alert>}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <Card className="space-y-4">
          <Alert>{formError}</Alert>
          <Input label="Name" error={errors.product_name?.message} {...register('product_name')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Category"
              error={errors.category_id?.message}
              {...register('category_id')}
            >
              <option value="">Choose a category</option>
              {categoryOptions(categories.data).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
            <Select
              label="Sold by"
              hint="KG is sold in steps of 0.25 kg; dozen and piece in whole numbers."
              error={errors.unit?.message}
              {...register('unit')}
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {unitLabel(u)}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Price (Rs per unit)"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              error={errors.price?.message}
              {...register('price')}
            />
            {isNew && (
              <Input
                label="Stock to start with"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                error={errors.stock_qty?.message}
                {...register('stock_qty')}
              />
            )}
            <Input
              label="Low-stock alert at"
              hint="Shown as low stock at or below this amount."
              type="number"
              inputMode="numeric"
              min="0"
              error={errors.low_stock_threshold?.message}
              {...register('low_stock_threshold')}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Origin (optional)"
              placeholder="e.g. Swat"
              error={errors.origin?.message}
              {...register('origin')}
            />
            <Input
              label="Health tip (optional)"
              placeholder="e.g. Rich in vitamin C"
              error={errors.health_tip?.message}
              {...register('health_tip')}
            />
          </div>
          <Textarea
            label="Description (optional)"
            error={errors.description?.message}
            {...register('description')}
          />
          <div className="flex flex-wrap gap-6">
            <label className="flex min-h-11 items-center gap-2 text-ink">
              <input type="checkbox" className="h-5 w-5" {...register('is_featured')} />
              Featured on the landing page
            </label>
            <label className="flex min-h-11 items-center gap-2 text-ink">
              <input type="checkbox" className="h-5 w-5" {...register('is_active')} />
              Active (shown in the shop)
            </label>
          </div>
        </Card>

        <Card>
          <ImageUpload
            currentUrl={product?.image_url}
            file={file}
            onChange={(picked) => {
              setFile(picked);
              setImageError('');
            }}
            error={imageError}
          />
        </Card>

        <div className="flex gap-3">
          <Button type="submit" loading={isSubmitting}>
            {isNew ? 'Create product' : 'Save'}
          </Button>
          <Link
            to="/admin/products"
            className="inline-flex min-h-11 items-center rounded-card px-4 font-medium text-ink hover:bg-brand-soft"
          >
            Cancel
          </Link>
        </div>
      </form>

      {!isNew && (
        <Card className="space-y-3">
          <h2 className="font-heading text-lg font-bold text-ink">Stock</h2>
          <p className="text-sm text-muted">
            Set the exact amount after counting, or add what arrived (use a minus sign to remove,
            e.g. -2 for spoiled fruit).
          </p>
          <StockEditor product={product} />
        </Card>
      )}
    </div>
  );
}
