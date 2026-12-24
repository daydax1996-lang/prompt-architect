import { classifyDomain, type Domain } from './domain';

/**
 * Builds an image prompt for a "visual preview" adapted to the domain:
 *   - app / website   → UI mockup screen
 *   - music           → album cover / music graphic
 *   - image           → the requested visual
 *   - text            → a clean content card (article/quote)
 *   - video           → a storyboard strip
 *   - audio           → a waveform / podcast card
 *
 * Phrased positively ("a rendered …"), never negatively ("do not make a photo"):
 * a negative instruction makes the image model answer in text instead of an image.
 */
export function buildMockupPrompt(task: string, refinement?: string, domain?: Domain | Domain[]): string {
  const d: Domain = Array.isArray(domain) ? (domain[0] ?? classifyDomain(task).domain) : (domain ?? classifyDomain(task).domain);
  const extra = refinement?.trim() ? ` Refinement: ${refinement.trim()}.` : '';

  switch (d) {
    case 'music':
      return `An album cover / music artwork (square, striking, professional, flat illustration style) for: ${task.trim()}${extra} Show the title and a matching visual mood (instruments, abstract rhythm shapes, gradient) — a record sleeve, not a web page.`;
    case 'image':
      return `A high-quality visual illustration matching the request: ${task.trim()}${extra} Clean composition, balanced palette, professional finish.`;
    case 'video':
      return `A horizontal film storyboard strip with 4 frames (clean sketch style, neutral palette) illustrating: ${task.trim()}${extra} Each frame has a short caption and the key shot.`;
    case 'audio':
      return `A clean podcast/audio card showing a sound waveform, a title and short metadata (minimal flat UI card, neutral palette) for: ${task.trim()}${extra}`;
    case 'text':
      return `A clean, readable content card / article preview (typographic layout, headline, short paragraphs, neutral palette, lots of white space) showing the expected result for: ${task.trim()}${extra}`;
    case 'website':
    case 'app':
    default:
      return `A clean, modern UI mockup screen (a rendered desktop web app interface, flat vector look, neutral grey-and-blue palette, plenty of white space, crisp readable labels). The app: ${task.trim()}.${extra} Show the actual screen layout: header bar, sidebar or navigation, content cards, table rows and primary buttons populated with realistic placeholder content.`;
  }
}

/** Title of an iteration. */
export function iterationTitle(index: number): string {
  return `v${index + 1}`;
}
