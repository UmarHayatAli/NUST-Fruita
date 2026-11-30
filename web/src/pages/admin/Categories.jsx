// /admin/categories (F41, spec 12.2): the category tree with add, rename, move to another
// parent, and delete. The database refuses a duplicate name, a category inside itself, and
// deleting a category that still has products or sub-categories; those answers are shown
// as they come.
import { categoryCreateSchema } from '@fruita/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderTree, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  createCategory,
  deleteCategory,
  getAdminCategories,
  updateCategory,
} from '../../api/admin.js';
import { categoryOptions } from '../../components/admin/categoryOptions.js';
import { applyServerError } from '../../components/formErrors.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

// After any change: the admin tree, the shop's chips and the product lists may all change.
function useRefresh() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ['admin'] });
    queryClient.invalidateQueries({ queryKey: ['catalog'] });
  };
}

export default function Categories() {
  const tree = useQuery({ queryKey: ['admin', 'categories'], queryFn: getAdminCategories });
  const [toDelete, setToDelete] = useState(null);

  return (
    <div className="max-w-3xl space-y-5">
      <h1 className="font-heading text-3xl font-bold text-ink">Categories</h1>

      <AddCategory tree={tree.data} />

      {tree.isPending ? (
        <div className="space-y-2" role="status" aria-label="Loading categories">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : tree.isError ? (
        <Alert>{tree.error.message}</Alert>
      ) : tree.data.length === 0 ? (
        <EmptyState icon={FolderTree} title="No categories yet">
          Add the first category above.
        </EmptyState>
      ) : (
        <Card className="p-0">
          <ul aria-label="Category tree" className="divide-y divide-line">
            {tree.data.map((node) => (
              <CategoryNode
                key={node.category_id}
                node={node}
                depth={0}
                tree={tree.data}
                onDelete={setToDelete}
              />
            ))}
          </ul>
        </Card>
      )}

      <DeleteDialog category={toDelete} onClose={() => setToDelete(null)} />
    </div>
  );
}

function AddCategory({ tree }) {
  const refresh = useRefresh();
  const [formError, setFormError] = useState(null);
  const [added, setAdded] = useState(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(categoryCreateSchema),
    defaultValues: { category_name: '', parent_category_id: '' },
  });

  const onSubmit = async (values) => {
    setFormError(null);
    setAdded(null);
    try {
      const created = await createCategory(values);
      reset({ category_name: '', parent_category_id: values.parent_category_id ?? '' });
      setAdded(`Added "${created.category_name}".`);
      refresh();
    } catch (err) {
      setFormError(applyServerError(err, setError, ['category_name', 'parent_category_id']));
    }
  };

  return (
    <Card>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">Add a category</h2>
        <Alert>{formError}</Alert>
        {added && <Alert type="success">{added}</Alert>}
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
          <Input
            label="Name"
            error={errors.category_name?.message}
            {...register('category_name')}
          />
          <Select
            label="Inside"
            error={errors.parent_category_id?.message}
            {...register('parent_category_id')}
          >
            <option value="">(top level)</option>
            {categoryOptions(tree).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
          <Button type="submit" loading={isSubmitting} className="sm:mt-6">
            Add
          </Button>
        </div>
      </form>
    </Card>
  );
}

function CategoryNode({ node, depth, tree, onDelete }) {
  const [editing, setEditing] = useState(false);
  const subCount = node.children.length;
  return (
    <li>
      {editing ? (
        <EditCategory node={node} tree={tree} depth={depth} onDone={() => setEditing(false)} />
      ) : (
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"
          style={{ paddingLeft: `${1 + depth * 1.75}rem` }}
        >
          <div>
            <span className="font-medium text-ink">{node.category_name}</span>
            <span className="ml-2 text-sm text-muted">
              {node.product_count} product{node.product_count === 1 ? '' : 's'}
              {subCount > 0 && ` · ${subCount} sub-categor${subCount === 1 ? 'y' : 'ies'}`}
            </span>
          </div>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              onClick={() => setEditing(true)}
              aria-label={`Rename or move ${node.category_name}`}
              className="px-3"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
            </Button>
            <Button
              variant="ghost"
              onClick={() => onDelete(node)}
              aria-label={`Delete ${node.category_name}`}
              className="px-3 text-danger"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
            </Button>
          </div>
        </div>
      )}
      {subCount > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {node.children.map((child) => (
            <CategoryNode
              key={child.category_id}
              node={child}
              depth={depth + 1}
              tree={tree}
              onDelete={onDelete}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

// Rename and/or move. The parent list leaves out this category and everything inside it.
function EditCategory({ node, tree, depth, onDone }) {
  const refresh = useRefresh();
  const parentId = findParent(tree, node.category_id);
  const [name, setName] = useState(node.category_name);
  const [parent, setParent] = useState(parentId ? String(parentId) : '');
  const save = useMutation({
    mutationFn: (body) => updateCategory(node.category_id, body),
    onSuccess: () => {
      refresh();
      onDone();
    },
  });

  function submit(e) {
    e.preventDefault();
    const body = {};
    if (name.trim() !== node.category_name) body.category_name = name.trim();
    if (parent !== (parentId ? String(parentId) : '')) body.parent_category_id = parent || null;
    if (Object.keys(body).length === 0) return onDone();
    save.mutate(body);
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-2 bg-brand-soft/40 px-4 py-3"
      style={{ paddingLeft: `${1 + depth * 1.75}rem` }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Name"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
        <Select label="Inside" value={parent} onChange={(e) => setParent(e.target.value)}>
          <option value="">(top level)</option>
          {categoryOptions(tree, node.category_id).map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </Select>
      </div>
      <Alert>{save.error?.message}</Alert>
      <div className="flex gap-2">
        <Button type="submit" loading={save.isPending}>
          Save
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function DeleteDialog({ category, onClose }) {
  const refresh = useRefresh();
  const remove = useMutation({
    mutationFn: () => deleteCategory(category.category_id),
    onSuccess: () => {
      refresh();
      close();
    },
  });
  function close() {
    remove.reset();
    onClose();
  }
  return (
    <ConfirmDialog
      open={Boolean(category)}
      title={`Delete "${category?.category_name}"?`}
      confirmLabel="Delete"
      danger
      loading={remove.isPending}
      error={remove.error?.message}
      onConfirm={() => remove.mutate()}
      onCancel={close}
    >
      Only an empty category can be deleted: one with no products and no sub-categories.
    </ConfirmDialog>
  );
}

function findParent(nodes, id, parent = null) {
  for (const node of nodes) {
    if (node.category_id === id) return parent;
    const found = findParent(node.children, id, node.category_id);
    if (found !== undefined) return found;
  }
  return undefined;
}
