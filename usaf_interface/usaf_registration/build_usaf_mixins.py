"""Turn the usaf_registration modules into mixins plus a typed host class.

What it does
    Each listed module's top-level functions become methods of a mixin class.
    ``self`` is annotated as ``UsafRegistrationProtocol`` so a type checker can
    follow attributes and methods across mixins. Cross-module ``from .x import
    function`` lines are removed, because those functions are no longer module
    globals; calls that still use the bare name are rewritten to ``self.name``.
    ``usaf_registration_protocol.py`` is the intermediate class that inherits
    every mixin and declares ``C``. ``__init__.py`` keeps ``UsafRegistration``
    and makes it inherit that protocol instead of importing functions into the
    class body.

Files it changes
    classic_warp.py      -> ClassicWarpMixin
    elastix_warp.py      -> ElastixWarpMixin
    helper.py            -> HelperMixin
    pattern_crop.py      -> PatternCropMixin
    pt_adjust.py         -> PtAdjustMixin
    scoring.py           -> ScoringMixin
    sift_warp.py         -> SiftWarpMixin
    transforms.py        -> TransformsMixin
    usaf_algo.py         -> UsafAlgoMixin
    yolo_model.py        -> YoloModelMixin
        Also re-exports BASE_DIR and the model paths as class attributes so
        UsafRegistration.MODEL_PATH still works. The module-level names stay,
        because method bodies and default arguments read them as globals.
    usaf_registration_protocol.py
        Written. UsafRegistrationProtocol(mixins...) with ``C: UsafConfig``.
    __init__.py
        Written. UsafRegistration(UsafRegistrationProtocol) whose __init__
        stores the per-instance UsafConfig.

Files it does not change
    constants.py, except_list.py
    matched_filter/  (standalone reader, not part of UsafRegistration)

Run from anywhere:
    python usaf_interface/usaf_registration/build_usaf_mixins.py

A module that already contains its mixin class is left as it is, so a second
run does not wrap the methods again. The protocol and __init__.py are rewritten
each run.
"""

from __future__ import annotations

import ast
import symtable
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent

# Module file -> mixin class. Order is the protocol's base order.
MIXINS = {
    "classic_warp.py": "ClassicWarpMixin",
    "elastix_warp.py": "ElastixWarpMixin",
    "helper.py": "HelperMixin",
    "pattern_crop.py": "PatternCropMixin",
    "pt_adjust.py": "PtAdjustMixin",
    "scoring.py": "ScoringMixin",
    "sift_warp.py": "SiftWarpMixin",
    "transforms.py": "TransformsMixin",
    "usaf_algo.py": "UsafAlgoMixin",
    "yolo_model.py": "YoloModelMixin",
}

# Stay module globals (methods read them by name) and also become class attributes.
YOLO_CLASS_ATTRS = (
    "BASE_DIR",
    "MODEL_PATH",
    "NUM_MODEL_PATH",
    "RES_MODEL_PATH",
    "PT4_MODEL_PATH",
    "SINGLE_SCANLINE_MODEL_PATH",
)

PROTOCOL = "UsafRegistrationProtocol"


def newline_of(text: str) -> str:
    return "\r\n" if "\r\n" in text else "\n"


def top_level_functions(tree: ast.AST) -> list[ast.FunctionDef | ast.AsyncFunctionDef]:
    return [n for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]


def function_start(node: ast.FunctionDef | ast.AsyncFunctionDef) -> int:
    lines = [node.lineno]
    lines.extend(d.lineno for d in node.decorator_list)
    return min(lines)


def method_names(tree: ast.AST) -> set[str]:
    return {n.name for n in top_level_functions(tree)}


def load_method_index() -> dict[str, set[str]]:
    index = {}
    for filename in MIXINS:
        source = (ROOT / filename).read_text(encoding="utf-8")
        index[filename] = method_names(ast.parse(source))
    return index


def rewrite_bare_calls(tree: ast.AST, table: symtable.SymbolTable, names: set[str]) -> list[tuple[int, int, str]]:
    """Insert ``self.`` in front of bare loads of mixin methods inside functions."""
    edits: list[tuple[int, int, str]] = []

    def walk(node: ast.AST, scope: symtable.SymbolTable) -> None:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            inner = scope.lookup(node.name).get_namespace()
            for stmt in node.body:
                walk(stmt, inner)
            return
        if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load) and node.id in names:
            sym = scope.lookup(node.id)
            if sym.is_global():
                edits.append((node.lineno, node.col_offset, "self."))
            return
        for child in ast.iter_child_nodes(node):
            walk(child, scope)

    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            walk(node, table)
    return edits


def import_edits(tree: ast.AST, names: set[str]) -> tuple[set[int], list[tuple[int, str]]]:
    """Drop ``from .<mixin module> import <method>`` statements.

    Returns line numbers to delete, and (lineno, replacement text) for imports
    that also bind a name that is not a method.
    """
    modules = {Path(name).stem for name in MIXINS}
    delete: set[int] = set()
    replace: list[tuple[int, str]] = []
    for node in tree.body:
        if not isinstance(node, ast.ImportFrom) or node.level != 1 or node.module not in modules:
            continue
        kept = [a for a in node.names if a.name not in names]
        removed = [a for a in node.names if a.name in names]
        if not removed:
            continue
        for lineno in range(node.lineno, node.end_lineno + 1):
            delete.add(lineno)
        if kept:
            parts = []
            for alias in kept:
                parts.append(alias.name if alias.asname is None else f"{alias.name} as {alias.asname}")
            replace.append((node.lineno, f"from .{node.module} import {', '.join(parts)}"))
    return delete, replace


def apply_column_inserts(line: str, edits: list[tuple[int, str]]) -> str:
    for col, text in sorted(edits, key=lambda item: item[0], reverse=True):
        line = line[:col] + text + line[col:]
    return line


def self_annotations(functions: list[ast.FunctionDef | ast.AsyncFunctionDef]) -> list[tuple[int, int, str]]:
    edits = []
    for node in functions:
        if not node.args.args:
            continue
        arg = node.args.args[0]
        if arg.arg != "self" or arg.annotation is not None:
            continue
        edits.append((arg.lineno, arg.end_col_offset, f": {PROTOCOL}"))
    return edits


def transform_source(filename: str, class_name: str, all_methods: set[str]) -> str:
    path = ROOT / filename
    source = path.read_text(encoding="utf-8")
    if f"class {class_name}" in source:
        print(f"skip {filename}: {class_name} already defined")
        return source

    nl = newline_of(source)
    tree = ast.parse(source)
    functions = top_level_functions(tree)
    if not functions:
        raise SystemExit(f"{filename} has no top-level functions to wrap")

    table = symtable.symtable(source, filename, "exec")
    inserts: dict[int, list[tuple[int, str]]] = {}
    for lineno, col, text in self_annotations(functions) + rewrite_bare_calls(tree, table, all_methods):
        inserts.setdefault(lineno, []).append((col, text))

    delete, replacements = import_edits(tree, all_methods)
    replace_at = {lineno: text for lineno, text in replacements}
    start = min(function_start(n) for n in functions)
    end = max(n.end_lineno for n in functions)

    out: list[str] = []
    out.append(f"from __future__ import annotations{nl}")
    out.append(nl)
    out.append(f"from typing import TYPE_CHECKING{nl}")
    out.append(nl)
    out.append(f"if TYPE_CHECKING:{nl}")
    out.append(f"    from .usaf_registration_protocol import {PROTOCOL}{nl}")
    out.append(nl)

    lines = source.splitlines(keepends=True)
    inserted_class = False
    for lineno, line in enumerate(lines, 1):
        if lineno in delete:
            if lineno in replace_at:
                out.append(replace_at[lineno] + nl)
            continue
        if lineno in inserts:
            line = apply_column_inserts(line, inserts[lineno])
        if start <= lineno <= end:
            if not inserted_class:
                out.append(f"class {class_name}:{nl}")
                out.append(f'    """Mixin for UsafRegistration. self is {PROTOCOL}."""{nl}')
                out.append(nl)
                inserted_class = True
            if line.strip():
                line = "    " + line
        out.append(line)

    if filename == "yolo_model.py":
        if out and not out[-1].endswith(nl):
            out[-1] += nl
        out.append(nl)
        for attr in YOLO_CLASS_ATTRS:
            binding = f"{class_name}.{attr} = {attr}{nl}"
            if binding not in "".join(out):
                out.append(binding)

    return "".join(out)


def write_protocol(nl: str = "\n") -> None:
    lines = [
        '"""Typed host shared by UsafRegistration and its mixins.',
        "",
        "Mixin methods annotate self as UsafRegistrationProtocol. The protocol",
        "inherits the mixins and declares instance state, and it does not redeclare",
        "mixin methods, so static lookup of self.method lands on the mixin.",
        '"""',
        "",
        "from __future__ import annotations",
        "",
        "from .constants import UsafConfig",
    ]
    for filename, class_name in MIXINS.items():
        lines.append(f"from .{Path(filename).stem} import {class_name}")
    lines.append("")
    lines.append(f"class {PROTOCOL}(")
    for class_name in MIXINS.values():
        lines.append(f"    {class_name},")
    lines.append("):")
    lines.append('    """Intermediate base that restores static linking across the mixins."""')
    lines.append("")
    lines.append("    C: UsafConfig")
    lines.append("")
    text = nl.join(lines)
    if not text.endswith(nl):
        text += nl
    (ROOT / "usaf_registration_protocol.py").write_text(text, encoding="utf-8")
    print("wrote usaf_registration_protocol.py")


def write_init(nl: str = "\n") -> None:
    lines = [
        "from .constants import UsafConfig",
        f"from .usaf_registration_protocol import {PROTOCOL}",
        "",
        "",
        f"class UsafRegistration({PROTOCOL}):",
        '    """USAF registration entry point; owns a per-instance UsafConfig."""',
        "",
        "    def __init__(self, config: UsafConfig | None = None):",
        "        self.C = config if config is not None else UsafConfig()",
        "",
        "",
        '__all__ = ["UsafRegistration"]',
        "",
    ]
    (ROOT / "__init__.py").write_text(nl.join(lines), encoding="utf-8")
    print("wrote __init__.py")


def check_duplicate_methods(index: dict[str, set[str]]) -> None:
    seen: dict[str, str] = {}
    for filename, names in index.items():
        for name in names:
            if name in seen:
                raise SystemExit(f"duplicate method {name} in {seen[name]} and {filename}")
            seen[name] = filename


def main() -> None:
    index = load_method_index()
    # Methods already wrapped are still top-level functions of the mixin class,
    # so a second run sees no module-level functions. Guard before that.
    already = []
    pending = []
    for filename, class_name in MIXINS.items():
        source = (ROOT / filename).read_text(encoding="utf-8")
        if f"class {class_name}" in source:
            already.append(filename)
        else:
            pending.append(filename)
    if pending:
        check_duplicate_methods({name: index[name] for name in pending})
    all_methods = set().union(*index.values()) if index else set()
    for filename in pending:
        class_name = MIXINS[filename]
        updated = transform_source(filename, class_name, all_methods)
        (ROOT / filename).write_text(updated, encoding="utf-8")
        print(f"wrote {filename} -> {class_name}")
    for filename in already:
        print(f"skip {filename}")
    write_protocol()
    write_init()


if __name__ == "__main__":
    sys.exit(main())
