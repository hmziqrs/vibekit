import { search_page_title } from "#lib/paraglide/messages/search_page_title.js";
import { search_page_title_query } from "#lib/paraglide/messages/search_page_title_query.js";

import type { PageLoad } from "./$types";

export const load: PageLoad = ({ url }) => {
  const query = url.searchParams.get("q");
  return { title: query ? search_page_title_query({ query }) : search_page_title() };
};
