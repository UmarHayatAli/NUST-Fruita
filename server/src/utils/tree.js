// Turns flat category rows {category_id, parent_category_id, ...} into a tree:
// [{category_id, ..., children: [...]}]. Used by the shop and by the admin category editor.
export function buildCategoryTree(rows) {
  const byId = new Map(rows.map((c) => [c.category_id, { ...c, children: [] }]));
  const roots = [];
  for (const node of byId.values()) {
    const parent = byId.get(node.parent_category_id);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const clean = ({ parent_category_id: _parent, children, ...rest }) => ({
    ...rest,
    children: children.map(clean),
  });
  return roots.map(clean);
}
