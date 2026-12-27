// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import type { Drawing } from '../../core/types'
import { importSvg } from './importSvg'
import { boxOf, outlines, warnings } from './testkit'

/** Files as drawing programs write them, shortened but with all their habits. */

const read = (text: string): Drawing => importSvg(text, 'file')

describe('Illustrator', () => {
  test('"Save as": a DOCTYPE with entities, st classes, a switch with private data and points as units', () => {
    const drawing = read(`<?xml version="1.0" encoding="utf-8"?>
<!-- Generator: Adobe Illustrator 27.0.0, SVG Export Plug-In . SVG Version: 6.00 Build 0)  -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [
	<!ENTITY ns_extend "http://ns.adobe.com/Extensibility/1.0/">
	<!ENTITY ns_ai "http://ns.adobe.com/AdobeIllustrator/10.0/">
	<!ENTITY ns_svg "http://www.w3.org/2000/svg">
	<!ENTITY ns_xlink "http://www.w3.org/1999/xlink">
]>
<svg version="1.1" id="Layer_1" xmlns:x="&ns_extend;" xmlns:i="&ns_ai;" xmlns="&ns_svg;" xmlns:xlink="&ns_xlink;"
	 x="0px" y="0px" width="283.4646px" height="283.4646px" viewBox="0 0 283.4646 283.4646"
	 style="enable-background:new 0 0 283.4646 283.4646;" xml:space="preserve">
<style type="text/css">
	.st0{fill:#FFFFFF;}
	.st1{fill:none;stroke:#231F20;stroke-width:0.25;stroke-miterlimit:10;}
	.st2{clip-path:url(#SVGID_2_);fill:#ED1C24;}
	.st3{display:none;}
</style>
<switch>
	<foreignObject requiredExtensions="&ns_ai;" x="0" y="0" width="1" height="1">
		<i:aipgfRef xlink:href="#adobe_illustrator_pgf"></i:aipgfRef>
	</foreignObject>
	<g i:extraneous="self">
		<rect class="st0" width="283.4646" height="283.4646"/>
		<rect x="0" y="0" class="st1" width="283.4646" height="283.4646"/>
		<g>
			<defs>
				<rect id="SVGID_1_" x="28.3" y="28.3" width="85" height="85"/>
			</defs>
			<clipPath id="SVGID_2_">
				<use xlink:href="#SVGID_1_"  style="overflow:visible;"/>
			</clipPath>
			<path class="st2" d="M28.3,28.3h85v85h-85V28.3z"/>
		</g>
		<g id="guides" class="st3"><line class="st1" x1="0" y1="0" x2="50" y2="50"/></g>
		<text transform="matrix(1 0 0 1 100 200)"><tspan x="0" y="0">Logo</tspan></text>
	</g>
</switch>
<i:aipgf id="adobe_illustrator_pgf">eJzsvWmTHcl1IPg</i:aipgf>
</svg>`)
    expect(outlines(drawing)).toHaveLength(2)
    // 283.4646 units are 100 mm in points, but the file says px, and a px is 1/96 inch.
    expect(boxOf(drawing)).toEqual([0, 0, 75, 75])
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual([null, 'nonzero'])
    expect(warnings(drawing)).toEqual([
      'background rect 1',
      'unsupported-attribute clip-path 1',
      'unsupported-element text 1',
    ])
  })

  test('"Export as": minified, with cls classes, combined selectors and paths that lean on every shorthand', () => {
    const drawing = read(
      `<svg id="Layer_1" data-name="Layer 1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><style>.cls-1,.cls-3{fill:none;}.cls-1{stroke:#000;stroke-miterlimit:10;}.cls-2{fill:#fff;fill-rule:evenodd}</style></defs><title>icon</title><path class="cls-1" d="M48,0A48,48,0,1,1,0,48,48,48,0,0,1,48,0Z"/><path class="cls-2" d="M10,10H86V86H10ZM20,20V76H76V20Z"/><rect class="cls-3" width="96" height="96"/><polyline class="cls-1" points="24 48 40 64 72 32"/></svg>`,
    )
    expect(boxOf(drawing)).toEqual([0, 0, 25.4, 25.4])
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual([null, null, null])
    expect(outlines(drawing).at(-1)).toBe('6.35,12.7 10.583333,16.933333 19.05,8.466667')
    expect(warnings(drawing)).toEqual(['invisible rect 1'])
  })
})

describe('Figma', () => {
  test('attributes only, a clip around everything, a white page and gradients', () => {
    const drawing = read(`<svg width="240" height="120" viewBox="0 0 240 120" fill="none" xmlns="http://www.w3.org/2000/svg">
<g clip-path="url(#clip0_12_34)">
<rect width="240" height="120" fill="white"/>
<path d="M10 10L110 10" stroke="black" stroke-width="2" stroke-linecap="round"/>
<path fill-rule="evenodd" clip-rule="evenodd" d="M120 20H220V100H120V20ZM140 40V80H200V40H140Z" fill="#D9D9D9"/>
<circle cx="60" cy="70" r="19.5" fill="url(#paint0_linear_12_34)" stroke="#1E1E1E"/>
<g filter="url(#filter0_d_12_34)">
<rect x="24.5" y="100.5" width="71" height="9" rx="4.5" stroke="black" shape-rendering="crispEdges"/>
</g>
</g>
<defs>
<filter id="filter0_d_12_34" x="20" y="100" width="80" height="18" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"/>
</filter>
<linearGradient id="paint0_linear_12_34" x1="60" y1="50" x2="60" y2="90" gradientUnits="userSpaceOnUse">
<stop stop-color="white"/>
<stop offset="1" stop-color="#999999"/>
</linearGradient>
<clipPath id="clip0_12_34">
<rect width="240" height="120" fill="white"/>
</clipPath>
</defs>
</svg>`)
    const px = 25.4 / 96
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual([null, 'evenodd', 'nonzero', null])
    expect(boxOf({ ...drawing, shapes: drawing.shapes.slice(0, 1) })).toEqual([10, 10, 110, 10].map((n) => Math.round(n * px * 1e4) / 1e4))
    expect(boxOf({ ...drawing, shapes: drawing.shapes.slice(1, 2) })).toEqual([120, 20, 220, 100].map((n) => Math.round(n * px * 1e4) / 1e4))
    expect(warnings(drawing)).toEqual([
      'background rect 1',
      'gradient circle 1',
      'unsupported-attribute filter 1',
      'unsupported-attribute clip-path 1',
    ])
  })
})

describe('Figma with the Display P3 profile', () => {
  test('every colour is written twice, the second time for wide-gamut screens', () => {
    const drawing = read(`<svg width="96" height="96" viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg">
<rect width="96" height="96" fill="white" style="fill:white;fill-opacity:1;"/>
<rect x="8" y="8" width="16" height="16" fill="white" style="fill:white;fill:color(display-p3 1.0000 1.0000 1.0000);fill-opacity:1;"/>
<rect x="8" y="40" width="16" height="16" fill="#D9D9D9" style="fill:#D9D9D9;fill:color(display-p3 0.8510 0.8510 0.8510);fill-opacity:1;"/>
</svg>`)
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual(['nonzero'])
    expect(warnings(drawing)).toEqual(['background rect 1', 'white-area rect 1'])
  })
})

describe('Inkscape', () => {
  test('millimetres, inline styles, a moved layer, relative arcs and a named view of its own', () => {
    const drawing = read(`<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Created with Inkscape (http://www.inkscape.org/) -->
<svg
   width="210mm"
   height="297mm"
   viewBox="0 0 210 297"
   version="1.1"
   id="svg1"
   inkscape:version="1.3.2 (091e20e, 2023-11-25)"
   sodipodi:docname="drawing.svg"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:xlink="http://www.w3.org/1999/xlink"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:svg="http://www.w3.org/2000/svg">
  <sodipodi:namedview id="namedview1" pagecolor="#ffffff" inkscape:document-units="mm">
    <inkscape:grid id="grid1" units="mm" originx="0" originy="0"/>
  </sodipodi:namedview>
  <defs id="defs1">
    <linearGradient id="linearGradient1" inkscape:swatch="solid">
      <stop style="stop-color:#ffffff;stop-opacity:1;" offset="0" id="stop1"/>
    </linearGradient>
    <linearGradient xlink:href="#linearGradient1" id="linearGradient2" x1="0" y1="0" x2="1" y2="1"/>
    <inkscape:path-effect effect="spiro" id="path-effect1"/>
  </defs>
  <g inkscape:label="Layer 1" inkscape:groupmode="layer" id="layer1" transform="translate(10,-5)">
    <rect
       style="fill:none;fill-rule:evenodd;stroke:#000000;stroke-width:0.264583;stroke-dasharray:none"
       id="rect1" width="100" height="100" x="0" y="5"/>
    <path
       style="fill:url(#linearGradient2);fill-opacity:1;stroke:none"
       d="m 20,25 h 30 v 30 h -30 z"
       id="path1" sodipodi:nodetypes="ccccc"/>
    <path
       sodipodi:type="arc"
       style="fill:#ff0000;stroke-width:0.26"
       id="path2" sodipodi:cx="50" sodipodi:cy="205"
       d="m 70,205 a 20,20 0 0 1 -20,20 20,20 0 0 1 -20,-20 20,20 0 0 1 20,-20 20,20 0 0 1 20,20 z"/>
    <text xml:space="preserve" style="font-size:10px" x="10" y="150" id="text1"><tspan
         sodipodi:role="line" id="tspan1" x="10" y="150">Hello</tspan></text>
    <flowRoot xml:space="preserve" id="flowRoot1" style="fill:black"><flowRegion id="flowRegion1"><rect id="rect2"
           width="50" height="50"/></flowRegion><flowPara id="flowPara1"/></flowRoot>
  </g>
  <g inkscape:groupmode="layer" id="layer2" inkscape:label="Notes" style="display:none">
    <path style="fill:none;stroke:#000000" d="M 0,0 H 10"/>
  </g>
</svg>`)
    expect(outlines(drawing).slice(0, 1)).toEqual(['10,0 110,0 110,100 10,100 Z'])
    expect(boxOf({ ...drawing, shapes: drawing.shapes.slice(1) })).toEqual([40, 180, 80, 220])
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual([null, 'nonzero'])
    expect(warnings(drawing)).toEqual(['unsupported-element text 1', 'white-area path 1'])
  })
})

describe('plots', () => {
  test('matplotlib: points, a white figure patch, glyphs through use and scaled text', () => {
    const drawing = read(`<?xml version="1.0" encoding="utf-8" standalone="no"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN"
  "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg xmlns:xlink="http://www.w3.org/1999/xlink" width="72pt" height="72pt" viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg" version="1.1">
 <metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></metadata>
 <defs>
  <style type="text/css">*{stroke-linejoin: round; stroke-linecap: butt}</style>
 </defs>
 <g id="figure_1">
  <g id="patch_1">
   <path d="M 0 72
L 72 72
L 72 0
L 0 0
z
" style="fill: #ffffff"/>
  </g>
  <g id="line2d_1">
   <defs>
    <path id="m1" d="M 0 0
L 0 3.5
" style="stroke: #000000; stroke-width: 0.8"/>
   </defs>
   <g>
    <use xlink:href="#m1" x="36" y="60" style="stroke: #000000; stroke-width: 0.8"/>
   </g>
  </g>
  <g transform="translate(36 70) scale(0.1 -0.1)">
   <defs><path id="DejaVuSans-31" d="M 10 0 L 20 0 L 20 60 L 10 60 z" transform="scale(0.5)"/></defs>
   <use xlink:href="#DejaVuSans-31"/>
   <use xlink:href="#DejaVuSans-31" transform="translate(63.623047 0)"/>
  </g>
  <path d="M 10 60 L 60 10 " clip-path="url(#p1)" style="fill: none; stroke: #1f77b4; stroke-width: 1.5; stroke-linecap: square"/>
 </g>
 <defs>
  <clipPath id="p1"><rect x="10" y="10" width="50" height="50"/></clipPath>
 </defs>
</svg>`)
    const pt = 25.4 / 72
    const [tick, one, , line] = drawing.shapes
    expect(drawing.shapes).toHaveLength(4)
    expect(tick.subPaths[0].start.x).toBeCloseTo(36 * pt, 9)
    expect(tick.subPaths[0].segments[0].to.y).toBeCloseTo(63.5 * pt, 9)
    expect(one.subPaths[0].start.x).toBeCloseTo((36 + 0.5) * pt, 9)
    expect(one.subPaths[0].segments[1].to.y).toBeCloseTo((70 - 3) * pt, 9)
    expect(line.subPaths[0].segments[0].to.x).toBeCloseTo(60 * pt, 9)
    expect(warnings(drawing)).toEqual(['background path 1', 'unsupported-attribute clip-path 1'])
  })

  test('ggplot2 through svglite: percentages, single quotes, a white frame around a white page', () => {
    const drawing = read(`<?xml version='1.0' encoding='UTF-8' ?>
<svg xmlns='http://www.w3.org/2000/svg' xmlns:xlink='http://www.w3.org/1999/xlink' class='svglite' width='360.00pt' height='360.00pt' viewBox='0 0 360.00 360.00'>
<defs>
  <style type='text/css'><![CDATA[
    .svglite line, .svglite polyline, .svglite polygon, .svglite path, .svglite rect, .svglite circle {
      fill: none;
      stroke: #000000;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-miterlimit: 10.00;
    }
    .svglite text {
      white-space: pre;
    }
  ]]></style>
</defs>
<rect width='100%' height='100%' style='stroke: none; fill: #FFFFFF;'/>
<defs>
  <clipPath id='cpMC4wMHwzNjAuMDB8MC4wMHwzNjAuMDA='>
    <rect x='0.00' y='0.00' width='360.00' height='360.00' />
  </clipPath>
</defs>
<g clip-path='url(#cpMC4wMHwzNjAuMDB8MC4wMHwzNjAuMDA=)'>
<rect x='0.000000000000028' y='0.00' width='360.00' height='360.00' style='stroke-width: 1.07; stroke: #FFFFFF; fill: #FFFFFF;' />
<circle cx='72.00' cy='72.00' r='1.95' style='stroke-width: 0.71; fill: #000000;' />
<polyline points='36.00,36.00 324.00,324.00 ' style='stroke-width: 1.07;' />
</g>
</svg>`)
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual(['nonzero', null])
    expect(outlines(drawing)[1]).toBe('12.7,12.7 114.3,114.3')
    expect(warnings(drawing)).toEqual(['background rect 2', 'unsupported-attribute clip-path 1'])
  })
})

describe('PDF converters', () => {
  test('Cairo and pdftocairo: percent colours, glyph symbols and matrix transforms', () => {
    const drawing = read(`<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="72pt" height="72pt" viewBox="0 0 72 72" version="1.1">
<defs>
<g>
<symbol overflow="visible" id="glyph0-0">
<path style="stroke:none;" d=""/>
</symbol>
<symbol overflow="visible" id="glyph0-1">
<path style="stroke:none;" d="M 2 -8 L 4 -8 L 4 0 L 2 0 Z M 2 -8 "/>
</symbol>
</g>
</defs>
<g id="surface1">
<rect x="0" y="0" width="72" height="72" style="fill:rgb(100%,100%,100%);fill-opacity:1;stroke:none;"/>
<path style="fill:none;stroke-width:4;stroke-linecap:butt;stroke-linejoin:miter;stroke:rgb(0%,0%,0%);stroke-opacity:1;stroke-miterlimit:10;" d="M 100 200 L 500 200 " transform="matrix(0.1,0,0,-0.1,0,72)"/>
<g style="fill:rgb(0%,0%,0%);fill-opacity:1;">
  <use xlink:href="#glyph0-0" x="0" y="36"/>
  <use xlink:href="#glyph0-1" x="36" y="36"/>
</g>
</g>
</svg>`)
    const pt = 25.4 / 72
    expect(boxOf({ ...drawing, shapes: drawing.shapes.slice(0, 1) })).toEqual([10, 52, 50, 52].map((n) => Math.round(n * pt * 1e4) / 1e4))
    expect(boxOf({ ...drawing, shapes: drawing.shapes.slice(1) })).toEqual([38, 28, 40, 36].map((n) => Math.round(n * pt * 1e4) / 1e4))
    expect(warnings(drawing)).toEqual(['background rect 1'])
  })
})

describe('tracers and CAD', () => {
  test('potrace: a flipped, scaled group and long relative curves', () => {
    const drawing = read(`<?xml version="1.0" standalone="no"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 20010904//EN"
 "http://www.w3.org/TR/2001/REC-SVG-20010904/DTD/svg10.dtd">
<svg version="1.0" xmlns="http://www.w3.org/2000/svg"
 width="720.000000pt" height="720.000000pt" viewBox="0 0 720.000000 720.000000"
 preserveAspectRatio="xMidYMid meet">
<metadata>
Created by potrace 1.16, written by Peter Selinger 2001-2019
</metadata>
<g transform="translate(0.000000,720.000000) scale(0.100000,-0.100000)"
fill="#000000" stroke="none">
<path d="M1000 6200 l0 -1000 1000 0 1000 0 0 1000 0 1000 -1000 0 -1000 0 0 -1000z m1500 0 l0
-500 -500 0 -500 0 0 500 0 500 500 0 500 0 0 -500z"/>
</g>
</svg>`)
    expect(drawing.shapes).toHaveLength(1)
    expect(drawing.shapes[0].subPaths).toHaveLength(2)
    expect(boxOf(drawing)).toEqual([100, 0, 300, 200].map((n) => Math.round(((n * 25.4) / 72) * 1e4) / 1e4))
    expect(drawing.warnings).toEqual([])
  })

  test('CorelDRAW: CDATA styles, a colour profile suffix and hundredths of a millimetre', () => {
    const drawing = read(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<!-- Creator: CorelDRAW X7 -->
<svg xmlns="http://www.w3.org/2000/svg" xml:space="preserve" width="50mm" height="50mm" version="1.1" style="shape-rendering:geometricPrecision; text-rendering:geometricPrecision; image-rendering:optimizeQuality; fill-rule:evenodd; clip-rule:evenodd"
viewBox="0 0 5000 5000"
 xmlns:xlink="http://www.w3.org/1999/xlink">
 <defs>
  <style type="text/css">
   <![CDATA[
    .str0 {stroke:#2B2A29;stroke-width:7.62;stroke-miterlimit:22.9256}
    .fil0 {fill:none}
    .fil1 {fill:#FEFEFE}
    .fil2 {fill:#2B2A29 icc-color(#CMYK, 0, 0, 0, 1)}
   ]]>
  </style>
 </defs>
 <g id="Layer_x0020_1">
  <metadata id="CorelCorpID_0Corel-Layer"/>
  <polygon class="fil1" points="0,0 5000,0 5000,5000 0,5000 "/>
  <path class="fil0 str0" d="M1000 1000l3000 0 0 3000 -3000 0 0 -3000z"/>
  <path class="fil2" d="M2000 2000l1000 0 0 1000 -1000 0z"/>
 </g>
</svg>`)
    expect(outlines(drawing)).toEqual(['10,10 40,10 40,40 10,40 10,10 Z', '20,20 30,20 30,30 20,30 Z'])
    expect(drawing.shapes.map(({ fill }) => fill)).toEqual([null, 'evenodd'])
    expect(warnings(drawing)).toEqual(['background polygon 1'])
  })
})

describe('web icons', () => {
  test('Feather: strokes in the current colour, a dot written as a hundredth of a unit', () => {
    const drawing = read(
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-alert-circle"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`,
    )
    expect(outlines(drawing).slice(1)).toEqual(['3.175,2.116667 3.175,3.175', '3.175,4.233333'])
    expect(boxOf(drawing)).toEqual([0.5292, 0.5292, 5.8208, 5.8208])
    expect(drawing.warnings).toEqual([])
  })

  test('Material: an empty square as big as the icon, which cannot be seen', () => {
    const drawing = read(
      `<svg xmlns="http://www.w3.org/2000/svg" height="24" viewBox="0 0 24 24" width="24"><path d="M0 0h24v24H0z" fill="none"/><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>`,
    )
    expect(drawing.shapes).toHaveLength(1)
    expect(drawing.shapes[0].fill).toBe('nonzero')
    expect(warnings(drawing)).toEqual(['invisible path 1'])
  })

  test('SVG Repo: transforms on the root and empty carrier groups', () => {
    const drawing = read(`<svg width="96px" height="96px" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" transform="matrix(-1, 0, 0, 1, 0, 0)rotate(0)">
<g id="SVGRepo_bgCarrier" stroke-width="0"></g>
<g id="SVGRepo_tracerCarrier" stroke-linecap="round" stroke-linejoin="round" stroke="#CCCCCC" stroke-width="0.048"></g>
<g id="SVGRepo_iconCarrier"> <path d="M4 12H10" stroke="#1C274C" stroke-width="1.5" stroke-linecap="round"></path> </g></svg>`)
    // Mirrored around the middle of the page.
    expect(outlines(drawing)).toEqual(['21.166667,12.7 14.816667,12.7'])
    expect(drawing.warnings).toEqual([])
  })
})

describe('diagrams', () => {
  test('draw.io: a light-dark background, labels as HTML and a closing note for old viewers', () => {
    const drawing = read(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg xmlns="http://www.w3.org/2000/svg" style="background: #ffffff; background-color: #ffffff;" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="121px" height="61px" viewBox="-0.5 -0.5 121 61"><defs/><rect fill="#ffffff" width="100%" height="100%" x="0" y="0" style="fill: light-dark(#ffffff, var(--ge-dark-color, #121212));"/><g><g data-cell-id="0"><g data-cell-id="1"><g data-cell-id="2"><g><rect x="0" y="0" width="120" height="60" fill="#ffffff" stroke="#000000" pointer-events="all" style="fill: light-dark(#ffffff, var(--ge-dark-color, #121212)); stroke: light-dark(#000000, #ffffff);"/></g><g><g transform="translate(-0.5 -0.5)"><switch><foreignObject style="overflow: visible; text-align: left;" pointer-events="none" width="100%" height="100%" requiredFeatures="http://www.w3.org/TR/SVG11/feature#Extensibility"><div xmlns="http://www.w3.org/1999/xhtml">Start</div></foreignObject><text x="60" y="34" fill="#000000" font-size="12px" text-anchor="middle">Start</text></switch></g></g></g></g></g></g><switch><g requiredFeatures="http://www.w3.org/TR/SVG11/feature#Extensibility"/><a transform="translate(0,-5)" xlink:href="https://www.drawio.com/doc/faq/svg-export-text-problems" target="_blank"><text text-anchor="middle" font-size="10px" x="50%" y="100%">Text is not SVG - cannot display</text></a></switch></svg>`)
    expect(outlines(drawing)).toEqual(['0.132292,0.132292 31.882292,0.132292 31.882292,16.007292 0.132292,16.007292 Z'])
    expect(warnings(drawing)).toEqual(['background rect 1', 'unsupported-element foreignObject 1'])
  })
})
