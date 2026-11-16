// There is no publisher-owned public endpoint yet. Configuration lives in the
// optional HTTPS feed setting; never point installed apps at a private repo or
// the retired upstream botmind-device-rules URL.
export {getCatalogFeed as getRulesUrl} from './catalog';
