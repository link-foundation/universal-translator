/* XXX was cs_conditions_index *cmd
 * Resolve a dot-separated key path such as "a.b.c" by walking the
 * children arrays of each key.
 *
 * On a match, *matched_key is set to the matching node and *base is
 * increased by the base values along the path.
 *
 * Dynamic keys (those with a parser) match by prefix. The parser
 * consumes the rest of the word and returns the condition index.
 */
static bool cs_find_key_r(char *word, const struct cs_cond_key *keys,
			  const struct cs_cond_key **prev_matched_key, u8 *cmd,
			  struct cs_cond_tmp *tmp)
{
	const struct cs_cond_key *key;
	char *dot = strchr(word, '.');

	/* Key part for static keys (payload may contain dots) */
	const size_t word_key_len = dot ? (size_t)(dot - word) : strlen(word);

	for (key = keys; key && key->name; key++)
	{
		/* Dynamic keys: compare the beggining of the full word as payload may contain dots */
		if (key->parser) {
			const size_t key_len = strlen(key->name);
			if (strncmp(key->name, word, key_len))
				continue;

			const u8 condition = key->parser(word + key_len, tmp);
			if (condition == CS_INVALID_CONDITION)
				return false;

			*prev_matched_key = key;
			*cmd += condition;
			return true;
		}

		/* Static keys: compare word's current key part */
		if (strncmp(key->name, word, word_key_len) || key->name[word_key_len] != '\0')
			continue;

		if (!dot) {
			*prev_matched_key = key;
			*cmd += key->cmd;
			return true;
		}

		/* Object keys: handle recursively */
		if (key->children &&
		    cs_find_key_r(dot + 1, key->children, prev_matched_key, cmd, tmp)) {
			*cmd += key->cmd;
			return true;
		}
		/* Let later rows match */
	}

	return false;
}
