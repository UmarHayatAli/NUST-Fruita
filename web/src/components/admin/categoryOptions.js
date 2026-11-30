// Flattens the category tree into a list for a <select>, children indented under their
// parent: [{ id, name, depth, label: "— Mangoes" }]. `exclude` leaves out one category and
// everything under it (a category cannot be moved inside itself).
export function categoryOptions(tree, exclude) {
  const list = [];
  const walk = (nodes, depth) => {
    for (const node of nodes) {
      if (node.category_id === exclude) continue;
      list.push({
        id: node.category_id,
        name: node.category_name,
        depth,
        label: `${'— '.repeat(depth)}${node.category_name}`,
      });
      walk(node.children, depth + 1);
    }
  };
  walk(tree ?? [], 0);
  return list;
}
