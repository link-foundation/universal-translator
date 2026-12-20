<?php
// Snapshot the built-in function names in the CLI runtime. Limit the list
// to the Core and standard extensions shared by the PHP target profiles.
// Run php experiments/issue-57-session/php-functions.php > data/runtime/php-functions.json
$functions = [];
foreach (['Core', 'standard'] as $module) {
    $extension = new ReflectionExtension($module);
    foreach (array_keys($extension->getFunctions()) as $name) {
        $functions[strtolower($name)] = true;
    }
}
$names = array_keys($functions);
sort($names, SORT_STRING);
echo "[\n  ", implode(",\n  ", array_map('json_encode', $names)), "\n]\n";
