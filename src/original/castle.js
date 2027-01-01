// Made by `tools/original/bring.mjs` from github.com/edsaperia/castle: change it there, not here.
import * as Exact from '../exact';
// ../edsaperia/castle/src/rng.ts
/** The same seed (a whole number, taken modulo 2^32) always gives the same sequence. The algorithm is mulberry32. */
function createRng(seed) {
	let state = seed >>> 0;
	return () => {
		state = state + 0x6d2b79f5 >>> 0;
		let t = state;
		t = Math.imul(t ^ t >>> 15, t | 1);
		t ^= t + Math.imul(t ^ t >>> 7, t | 61);
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
// ../edsaperia/castle/src/symmetry/symmetry.ts
var SYMMETRIES = [
	"none",
	"mirror",
	"axisMirror",
	"halfTurn",
	"quarterTurn",
	"twoMirrors",
	"fourMirrors",
	"eightfold"
];
var motion = (aa, ab, ba, bb) => ({
	aa,
	ab,
	ba,
	bb
});
var STAY = motion(1, 0, 0, 1);
var QUARTER = motion(0, -1, 1, 0);
var HALF$2 = motion(-1, 0, 0, -1);
var THREE_QUARTERS = motion(0, 1, -1, 0);
/** Across the line b = 0, in through the front gate, and across a = 0. */
var ACROSS_A = motion(1, 0, 0, -1);
var ACROSS_B = motion(-1, 0, 0, 1);
/** Across a = b and a = −b. */
var ACROSS_AXIS = motion(0, 1, 1, 0);
var ACROSS_OTHER_AXIS = motion(0, -1, -1, 0);
/** Every motion of each symmetry, staying put first. Doing any two in turn is another of them. */
var MOTIONS = {
	none: [STAY],
	mirror: [STAY, ACROSS_A],
	axisMirror: [STAY, ACROSS_AXIS],
	halfTurn: [STAY, HALF$2],
	quarterTurn: [
		STAY,
		QUARTER,
		HALF$2,
		THREE_QUARTERS
	],
	twoMirrors: [
		STAY,
		HALF$2,
		ACROSS_A,
		ACROSS_B
	],
	fourMirrors: [
		STAY,
		QUARTER,
		HALF$2,
		THREE_QUARTERS,
		ACROSS_A,
		ACROSS_B,
		ACROSS_AXIS,
		ACROSS_OTHER_AXIS
	],
	eightfold: [
		STAY,
		QUARTER,
		HALF$2,
		THREE_QUARTERS
	]
};
var isMirror = ({ aa, ab, ba, bb }) => aa * bb - ab * ba < 0;
var isSame = (one, other) => one.aa === other.aa && one.ab === other.ab && one.ba === other.ba && one.bb === other.bb;
/** Which motion of a symmetry does the same as its motion `first` and then its motion `then`. */
function inTurn(symmetry, first, then) {
	const motions = MOTIONS[symmetry];
	const [p, q] = [motions[first], motions[then]];
	const both = motion(q.aa * p.aa + q.ab * p.ba, q.aa * p.ab + q.ab * p.bb, q.ba * p.aa + q.bb * p.ba, q.ba * p.ab + q.bb * p.bb);
	return motions.findIndex((one) => isSame(one, both));
}
/** Which of a symmetry's motions a named one is. */
var indexOf = (symmetry, wanted) => MOTIONS[symmetry].findIndex((one) => isSame(one, wanted));
/** The sector's paths for a castle with this many, or null if they can't be shared out. */
function sectorPaths(symmetry, paths) {
	const size = MOTIONS[symmetry].length;
	const free = Math.floor(paths / size);
	const rest = paths % size;
	if (rest === 0) return {
		free,
		onLine: false
	};
	return (symmetry === "twoMirrors" || symmetry === "fourMirrors") && rest === size / 2 ? {
		free,
		onLine: true
	} : null;
}
function sectorEdges(symmetry) {
	const across = (path, line) => ({
		from: path,
		to: path,
		by: indexOf(symmetry, line)
	});
	switch (symmetry) {
		case "axisMirror": return [across("last", ACROSS_AXIS)];
		case "halfTurn": return [{
			from: "last",
			to: "first",
			by: indexOf(symmetry, HALF$2)
		}];
		case "quarterTurn":
		case "eightfold": return [{
			from: "last",
			to: "first",
			by: indexOf(symmetry, QUARTER)
		}];
		case "twoMirrors": return [across("last", ACROSS_B), across("first", ACROSS_A)];
		case "fourMirrors": return [across("last", ACROSS_AXIS), across("first", ACROSS_A)];
		default: return [];
	}
}
// ../edsaperia/castle/src/grid/grid.ts
/** Half the edge-to-edge width of an octagon with edge 1; the side of a grid square. */
var H = (1 + Math.SQRT2) / 2;
var QUARTER_KINDS = {
	main: {
		even: "tiltedSquare",
		octagon: "octagon",
		offset: "diamond"
	},
	gap: {
		even: "tiltedSquare",
		octagon: "diamond",
		offset: "octagon"
	}
};
/**
* Each quarter's outline after its centre, in the quadrant x ≥ 0, y ≥ 0 with the centre at the origin,
* anticlockwise from the x axis to the y axis.
*/
var QUARTER_RIMS = {
	tiltedSquare: [[H, 0], [0, H]],
	octagon: [
		[H, 0],
		[H, .5],
		[.5, H],
		[0, H]
	],
	diamond: [[Math.SQRT1_2, 0], [0, Math.SQRT1_2]]
};
/** The four grid squares round a corner, anticlockwise from the one up and to the right, as offsets to their names. */
var SQUARES_ROUND_CORNER = [
	[0, 0],
	[-1, 0],
	[-1, -1],
	[0, -1]
];
var isEven = (n) => n % 2 === 0;
function makeCutMap(region, cutOf) {
	const cuts = [];
	for (let row = 0; row < region.rows; row++) for (let column = 0; column < region.columns; column++) cuts.push(cutOf(region.u0 + column, region.v0 + row));
	return {
		...region,
		cuts
	};
}
/** The cut of grid square (u, v), or undefined outside the region. */
function cutAt(map, u, v) {
	const column = u - map.u0;
	const row = v - map.v0;
	if (column < 0 || row < 0 || column >= map.columns || row >= map.rows) return void 0;
	return map.cuts[row * map.columns + column];
}
/** The rim of the quarter in the given quadrant (0 to 3, anticlockwise) of a cell centred at (u, v). */
function quarterRim(u, v, kind, quadrant) {
	return QUARTER_RIMS[kind].map(([a, b]) => {
		const [x, y] = [
			[a, b],
			[-b, a],
			[-a, -b],
			[b, -a]
		][quadrant];
		return [u * H + x, v * H + y];
	});
}
/** The two pieces a cut makes of grid square (u, v), each an anticlockwise polygon starting at its own cell's centre. */
function squarePieces(u, v, cut) {
	const piece = (family) => {
		const quadrant = SQUARES_ROUND_CORNER.findIndex(([du, dv]) => familyAt(u - du, v - dv) === family);
		const [du, dv] = SQUARES_ROUND_CORNER[quadrant];
		const [cu, cv] = [u - du, v - dv];
		return [[cu * H, cv * H], ...quarterRim(cu, cv, QUARTER_KINDS[family][cut], quadrant)];
	};
	return {
		main: piece("main"),
		gap: piece("gap")
	};
}
/** Which family of cell is centred on corner (u, v), or undefined at an edge midpoint. */
function familyAt(u, v) {
	if (isEven(u) !== isEven(v)) return void 0;
	return isEven(u) ? "main" : "gap";
}
/** Drops repeated points, and points in the middle of a straight edge. */
function trueCorners(points) {
	const EPS = 1e-9;
	const distinct = points.filter((p, i) => {
		const before = points[(i + points.length - 1) % points.length];
		return Math.hypot(p[0] - before[0], p[1] - before[1]) > EPS;
	});
	return distinct.filter((p, i) => {
		const a = distinct[(i + distinct.length - 1) % distinct.length];
		const b = distinct[(i + 1) % distinct.length];
		return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > EPS;
	});
}
/**
* The complete cells of a region: those whose four quarters are all inside it. Cells cut off by the region's border
* are left out.
*/
function completeCells(map) {
	const cells = [];
	for (let v = map.v0 + 1; v < map.v0 + map.rows; v++) for (let u = map.u0 + 1; u < map.u0 + map.columns; u++) {
		const family = familyAt(u, v);
		if (!family) continue;
		const kinds = SQUARES_ROUND_CORNER.map(([du, dv]) => QUARTER_KINDS[family][cutAt(map, u + du, v + dv)]);
		cells.push({
			id: `${family}:${u},${v}`,
			family,
			u,
			v,
			shape: kinds.every((kind) => kind === kinds[0]) ? kinds[0] : "joining",
			outline: trueCorners(kinds.flatMap((kind, quadrant) => quarterRim(u, v, kind, quadrant)))
		});
	}
	return cells;
}
// ../edsaperia/castle/src/floorplan/lattice.ts
var DIRECTIONS = [
	[1, 0],
	[0, 1],
	[-1, 0],
	[0, -1]
];
function makeLattice(reach) {
	const size = 2 * reach + 1;
	const at = (a, b) => Math.abs(a) > reach || Math.abs(b) > reach ? -1 : (a + reach) * size + b + reach;
	const count = size * size;
	const as = Int32Array.from({ length: count + 1 }, (_, i) => Math.floor((i - 1) / size) - reach);
	const bs = Int32Array.from({ length: count + 1 }, (_, i) => (i - 1) % size - reach);
	const a = (cell) => as[cell + 1];
	const b = (cell) => bs[cell + 1];
	const neighbours = Array.from({ length: count }, (_, cell) => DIRECTIONS.map(([da, db]) => at(a(cell) + da, b(cell) + db)));
	return {
		reach,
		count,
		at,
		a,
		b,
		neighbours,
		besides: Int32Array.from(neighbours.flat()),
		mirror: (cell) => at(a(cell), -b(cell))
	};
}
/** Where a motion takes each cell. */
function imagesOf({ count, at, a, b }, { aa, ab, ba, bb }) {
	return Int32Array.from({ length: count }, (_, cell) => at(aa * a(cell) + ab * b(cell), ba * a(cell) + bb * b(cell)));
}
var corner = (lattice, cell) => [lattice.a(cell) - lattice.b(cell), lattice.a(cell) + lattice.b(cell)];
/** The cell's name in `src/grid/`. */
function cellId(lattice, cell) {
	const [u, v] = corner(lattice, cell);
	return `${u % 2 === 0 ? "main" : "gap"}:${u},${v}`;
}
/** The cell's middle, in plan. */
function centreOf(lattice, cell) {
	const [u, v] = corner(lattice, cell);
	return [u * H, v * H];
}
/** The grid square two neighbouring cells share. */
function sharedSquare(lattice, one, other) {
	const [[u, v], [s, t]] = [corner(lattice, one), corner(lattice, other)];
	return [Math.min(u, s), Math.min(v, t)];
}
/** Even cuts everywhere, except round the cells that are to be octagons. The region covers a disc of this radius. */
function cutsFor(lattice, octagons, radius) {
	const cuts = /* @__PURE__ */ new Map();
	for (const cell of octagons) {
		const [u, v] = corner(lattice, cell);
		const cut = u % 2 === 0 ? "octagon" : "offset";
		for (const [du, dv] of [
			[0, 0],
			[-1, 0],
			[-1, -1],
			[0, -1]
		]) cuts.set(`${u + du},${v + dv}`, cut);
	}
	const reach = Math.ceil(radius / H) + 1;
	return makeCutMap({
		u0: -reach,
		v0: -reach,
		columns: 2 * reach,
		rows: 2 * reach
	}, (u, v) => cuts.get(`${u},${v}`) ?? "even");
}
/**
* The edge two cells share, or null if they share none long enough for a way through. Neighbours share the cut of
* their grid square. Two octagons diagonally next to each other share one of their upright or level sides.
*/
function sharedEdge(lattice, octagons, one, other) {
	const [da, db] = [lattice.a(other) - lattice.a(one), lattice.b(other) - lattice.b(one)];
	if (Math.abs(da) + Math.abs(db) === 1) {
		const [u, v] = sharedSquare(lattice, one, other);
		const hasOctagon = [one, other].find((cell) => octagons.has(cell));
		const cut = hasOctagon === void 0 ? "even" : corner(lattice, hasOctagon)[0] % 2 === 0 ? "octagon" : "offset";
		const triangle = Object.values(squarePieces(u, v, cut)).find((piece) => piece.length === 3);
		return [triangle[1], triangle[2]];
	}
	if (Math.abs(da) === 1 && Math.abs(db) === 1 && octagons.has(one) && octagons.has(other)) {
		const [[x, y], [s, t]] = [centreOf(lattice, one), centreOf(lattice, other)];
		const [mx, my] = [(x + s) / 2, (y + t) / 2];
		return Math.abs(x - s) < 1e-9 ? [[mx - .5, my], [mx + .5, my]] : [[mx, my - .5], [mx, my + .5]];
	}
	return null;
}
/**
* A castle while it is being laid out: who has each cell of each floor.
*
* With a symmetry about its middle it is given the symmetry's motions, and then everything done to it is done to all
* the images too. A plain mirrored castle instead holds one half and the mirror line, and `unfold` writes the other
* half out at the end.
*/
var Building = class {
	lattice;
	floors;
	mainFloors;
	rooms = [];
	openings = [];
	stairs = [];
	arches = [];
	towers = [];
	stairwells = [];
	/** Halls that were put down before the routes, and still need a way in. */
	unhung = /* @__PURE__ */ new Set();
	/** `owner[floor][cell]`: the room there, FREE or SOLID. */
	owner;
	/** How many floors are built up on each cell. A floor built above that is a bridge, or stands on a roof. */
	height;
	/** The floors that are built with air beneath them, over what `height` says: from the first to the last, or 0. */
	spanFrom;
	spanTo;
	/** How many floors an arch needs to stand here under each of its ends. */
	support;
	/** The cells inside the outer edge of the curtain wall, and those of the wall itself. */
	inside;
	/** How many floors of a curtain wall's cell are solid, or 0. Its wall-walk is on the floor above those. */
	curtain;
	/** Cells to keep off: those that are not there, or not the same, on every side of a castle with free wings. */
	blocked;
	/** The cells over a river or a gorge, where there is no ground: what is built there stands on piers. */
	channel;
	/** The cells of a river that nothing is ever built over: a mill's wheel turns there. */
	openWater = /* @__PURE__ */ new Set();
	/** The lowest floor that may be built over the channel. */
	lowest = 1;
	/** The cells that are octagons on every floor, and those that must stay whole tilted squares. */
	octagons = /* @__PURE__ */ new Set();
	squares = /* @__PURE__ */ new Set();
	/** Each motion as a table: `images[motion][cell]`. The first is staying put. */
	images;
	/** Each motion's names for the places: `placeNames[motion][id]`. */
	placeNames = [];
	/** `floors` are the storeys there may be anything on, and `mainFloors` those that the routes use: up to the top room's. */
	constructor(lattice, floors, mainFloors, motions = MOTIONS.none) {
		this.lattice = lattice;
		this.floors = floors;
		this.mainFloors = mainFloors;
		this.images = motions.map((motion) => imagesOf(lattice, motion));
		this.owner = Array.from({ length: floors + 1 }, () => new Int32Array(lattice.count).fill(-1));
		this.height = new Uint8Array(lattice.count);
		this.spanFrom = new Uint8Array(lattice.count);
		this.spanTo = new Uint8Array(lattice.count);
		this.support = new Uint8Array(lattice.count);
		this.inside = new Uint8Array(lattice.count);
		this.curtain = new Uint8Array(lattice.count);
		this.blocked = new Uint8Array(lattice.count);
		this.channel = new Uint8Array(lattice.count);
	}
	/** Says what each motion calls the topology's places. */
	namePlaces(names) {
		this.placeNames = names;
	}
	get motionCount() {
		return this.images.length;
	}
	/** Where a motion takes a cell. */
	image(motion, cell) {
		return this.images[motion][cell];
	}
	/** Each cell with its images, or undefined without any symmetry. */
	get orbits() {
		if (this.images.length === 1) return void 0;
		return this.allOrbits ??= Array.from({ length: this.lattice.count }, (_, cell) => [...new Set(this.images.map((image) => image[cell]))]);
	}
	allOrbits;
	/** From here on, what is done is done once only. */
	endSymmetry() {
		this.images = this.images.slice(0, 1);
	}
	/** These cells and all their images. */
	withImages(cells) {
		return this.images.length === 1 ? cells.slice() : [...new Set(this.images.flatMap((image) => cells.map((cell) => image[cell])))];
	}
	/**
	* The motions that leave these cells, as a group, where they are; or null if some image covers a part of them only,
	* so that no room could stand there.
	*/
	keptBy(cells) {
		const group = new Set(cells);
		const kept = [];
		for (const [motion, image] of this.images.entries()) {
			const shared = cells.reduce((sum, cell) => sum + (group.has(image[cell]) ? 1 : 0), 0);
			if (shared === cells.length) kept.push(motion);
			else if (shared > 0) return null;
		}
		return kept;
	}
	/** Whether none of these cells is the image of another, or of itself. */
	isApart(cells) {
		return this.images.length === 1 || this.keptBy(cells)?.length === 1;
	}
	/** Returns a function that puts everything back as it is now. */
	remember() {
		const { owner, height, spanTo, octagons, squares, rooms, openings, stairs, stairwells } = this;
		const [owners, heights, octagon, square] = [
			owner.map((cells) => cells.slice()),
			height.slice(),
			new Set(octagons),
			new Set(squares)
		];
		const [spans, isInside, isUnhung, isOpen] = [
			spanTo.slice(),
			this.inside.slice(),
			new Set(this.unhung),
			new Set(this.openWater)
		];
		const roomCells = rooms.map(({ cells }) => cells);
		const [roomCount, openingCount, stairCount, stairwellCount] = [
			rooms.length,
			openings.length,
			stairs.length,
			stairwells.length
		];
		return () => {
			owners.forEach((cells, floor) => owner[floor].set(cells));
			height.set(heights);
			this.octagons = new Set(octagon);
			this.squares = new Set(square);
			rooms.length = roomCount;
			roomCells.forEach((cells, i) => {
				rooms[i].cells = cells;
			});
			openings.length = openingCount;
			stairs.length = stairCount;
			stairwells.length = stairwellCount;
			spanTo.set(spans);
			this.inside.set(isInside);
			this.unhung.clear();
			for (const room of isUnhung) this.unhung.add(room);
			this.openWater = new Set(isOpen);
		};
	}
	isFree(floor, cell) {
		return cell >= 0 && this.inside[cell] === 1 && this.blocked[cell] === 0 && this.owner[floor][cell] === -1 && !this.openWater.has(cell);
	}
	onSide(cell, side) {
		const b = this.lattice.b(cell);
		return side === "all" || (side === "line" ? b === 0 : b < 0);
	}
	/** Whether this is the wall-walk's floor of a cell of the curtain wall. */
	isWallWalk(floor, cell) {
		return this.curtain[cell] > 0 && floor === this.curtain[cell] + 1;
	}
	/** Whether something that can be built on stands on this floor of a cell. Below floor 1 is the ground. */
	isBuilt(floor, cell) {
		return this.isRoomy(floor, cell) || this.owner[floor][cell] === -2;
	}
	/** Whether there is to be a room here: the cell is built up this far, or this floor of it is carried over air. */
	isRoomy(floor, cell) {
		return this.height[cell] >= floor || this.spanFrom[cell] > 0 && floor >= this.spanFrom[cell] && floor <= this.spanTo[cell];
	}
	/** An octagon takes corners off its neighbours, so none of them can be an octagon or have to stay whole. */
	canBeOctagon(cell) {
		if (this.octagons.has(cell)) return true;
		return !this.squares.has(cell) && this.lattice.neighbours[cell].every((n) => !this.octagons.has(n) && !this.squares.has(n));
	}
	canStaySquare(cell) {
		return this.squares.has(cell) || !this.octagons.has(cell) && this.lattice.neighbours[cell].every((n) => !this.octagons.has(n));
	}
	addOctagon(cell) {
		for (const image of this.images) this.octagons.add(image[cell]);
	}
	addSquare(cell) {
		for (const image of this.images) this.squares.add(image[cell]);
	}
	/** Marks a cell as FREE, SOLID or TAKEN. */
	mark(floor, cell, as) {
		for (const image of this.images) this.owner[floor][image[cell]] = as;
	}
	/** Adds a room, and its images. Cells that lie across a mirror line are one room with their images. */
	addRoom(kind, floor, cells, more = {}) {
		const first = this.rooms.length;
		let whole = cells;
		if (this.images.length > 1 && this.keptBy(cells) === null) {
			const group = new Set(cells);
			const across = this.images.filter((image) => cells.some((cell) => group.has(image[cell])));
			whole = [...new Set(across.flatMap((image) => cells.map((cell) => image[cell])))];
			if (this.keptBy(whole) === null) throw new Error("A room lies partly over its own image.");
		}
		this.images.forEach((image, motion) => {
			const moved = motion === 0 ? whole : whole.map((cell) => image[cell]);
			if (motion > 0 && this.owner[floor][moved[0]] >= first) return;
			const room = {
				kind,
				floor,
				cells: moved,
				floorsHigh: 1,
				place: null,
				connection: null,
				...more
			};
			const index = this.rooms.push(motion === 0 ? room : {
				...room,
				...this.renamed(room, motion)
			}) - 1;
			for (let f = floor; f < floor + room.floorsHigh; f++) for (const cell of moved) this.owner[f][cell] = index;
		});
		return first;
	}
	renamed({ place, connection }, motion) {
		const names = this.placeNames[motion];
		return {
			place: place && names[place],
			connection: connection && {
				from: names[connection.from],
				to: names[connection.to]
			}
		};
	}
	/** Says which place or connection a room stands for, and its images with it. */
	nameRoom(index, name) {
		const { floor, cells } = this.rooms[index];
		this.images.forEach((image, motion) => {
			Object.assign(this.rooms[this.owner[floor][image[cells[0]]]], motion === 0 ? name : this.renamed(name, motion));
		});
	}
	/**
	* Gives one room's cells to another beside it on the same floor, and the same to their images. Only before the first
	* has any way in: it opens nothing. Whether it could be done, which it can't where a room would lie partly over its own
	* image; but with `across`, a room on a mirror line joins those on both sides of it into one.
	*/
	joinRoom(index, into, across = false) {
		const [small, large] = [this.rooms[index], this.rooms[into]];
		const both = [...large.cells, ...small.cells];
		if (this.keptBy(both) === null) {
			const group = new Set(both);
			const over = this.images.filter((image) => both.some((cell) => group.has(image[cell])));
			if (!across || this.keptBy([...new Set(over.flatMap((image) => both.map((cell) => image[cell])))]) === null) return false;
		}
		const owners = this.owner[small.floor];
		const pairs = this.images.map((image) => [image[small.cells[0]], image[large.cells[0]]]);
		for (const pair of pairs) {
			const [from, to] = pair.map((cell) => owners[cell]);
			const { cells } = this.rooms[from];
			if (from === to) continue;
			for (const cell of cells) owners[cell] = to;
			this.rooms[to].cells = [...this.rooms[to].cells, ...cells];
			this.rooms[from].cells = [];
		}
		return true;
	}
	/**
	* Takes cells from the rooms of one floor that have them, and any free ones, and makes them a room of their own: and
	* the same for their images. It stands for the one place that was among them, or else for the first cell's connection.
	* The ways that its cells had stay as they are, `isOpen` says which, and every two cells of it side by side are open to
	* each other. Which rooms were made.
	*/
	partRoom(floor, cells, kind, isOpen) {
		const { rooms, lattice } = this;
		const owners = this.owner[floor];
		const made = [];
		this.forImages(cells, (image) => {
			const own = cells.map(image);
			const from = [...new Set(own.map((cell) => owners[cell]).filter((index) => index >= 0))].map((index) => rooms[index]);
			const { place, connection } = from.find((room) => room.place !== null) ?? from[0];
			const group = new Set(own);
			for (const room of from) room.cells = room.cells.filter((cell) => !group.has(cell));
			const index = rooms.push({
				kind,
				floor,
				floorsHigh: 1,
				cells: own,
				place,
				connection
			}) - 1;
			for (const cell of own) owners[cell] = index;
			made.push(index);
		});
		for (const index of made) for (const one of rooms[index].cells) {
			const [a, b] = [lattice.a(one), lattice.b(one)];
			const across = this.octagons.has(one) ? [lattice.at(a + 1, b + 1), lattice.at(a + 1, b - 1)].filter((n) => this.octagons.has(n)) : [];
			for (const other of [
				lattice.neighbours[one][0],
				lattice.neighbours[one][1],
				...across
			]) if (other >= 0 && owners[other] === index && !isOpen(one, other)) this.openings.push({
				floor,
				one,
				other
			});
		}
		return made;
	}
	addStair(stair) {
		const { floor, cells } = this.rooms[stair.room];
		const done = /* @__PURE__ */ new Set();
		for (const image of this.images) {
			const room = this.owner[floor][image[cells[0]]];
			if (!done.has(room)) this.stairs.push({
				...stair,
				room,
				cell: image[stair.cell],
				...stair.over && stair.arrives !== void 0 ? {
					arrives: image[stair.arrives],
					over: stair.over.map((cell) => image[cell])
				} : {}
			});
			done.add(room);
		}
	}
	/** Notes an open stairwell whose rooms have been added. */
	addStairwell(stairwell) {
		this.forImages(stairwell.cells, (image) => {
			const landings = stairwell.landings.map(image);
			const rooms = stairwell.rooms.map((room) => this.owner[this.rooms[room].floor][image(this.rooms[room].cells[0])]);
			this.stairwells.push({
				...stairwell,
				cells: stairwell.cells.map(image),
				landings,
				rooms
			});
		});
	}
	/** Builds up to this floor under a room, so that it stands on something. */
	buildUnder(cells, floor) {
		for (const cell of this.withImages(cells)) {
			if (this.openWater.has(cell)) continue;
			if (this.spanFrom[cell] > 0 && floor >= this.spanFrom[cell]) {
				this.spanTo[cell] = Math.max(this.spanTo[cell], floor);
				continue;
			}
			this.height[cell] = Math.max(this.height[cell], floor);
			if (this.channel[cell] && this.lowest === 1 && this.owner[1][cell] === -4) this.owner[1][cell] = -1;
		}
	}
	/** Whether nothing stands over these cells of a river, nor is carried over them. */
	canStayOpen(cells) {
		return cells.every((cell) => cell >= 0 && this.channel[cell] === 1 && this.curtain[cell] === 0 && this.spanFrom[cell] === 0 && this.support[cell] === 0 && this.owner.every((owners, floor) => floor < 2 || owners[cell] === -1));
	}
	/** Keeps cells of a river open to the sky, whatever was to be built up over them. */
	keepOpen(cells) {
		for (const cell of cells) {
			this.openWater.add(cell);
			this.height[cell] = 0;
		}
	}
	/** Each different image of a group of cells, themselves first: `make` is given where every one of them goes. */
	forImages(cells, make) {
		const seen = /* @__PURE__ */ new Set();
		for (const table of this.images) {
			const key = cells.map((cell) => table[cell]).sort((x, y) => x - y).join();
			if (!seen.has(key)) make((cell) => table[cell]);
			seen.add(key);
		}
	}
	/** Carries a block of rooms over air, and keeps the air under it open. */
	addArch(arch) {
		this.forImages(arch.cells, (image) => {
			const cells = arch.cells.map(image);
			const [first, second] = [cells[0], cells[1]];
			const along = Math.abs(this.lattice.a(first) - this.lattice.a(second)) === 1 ? "a" : "b";
			this.arches.push({
				...arch,
				cells,
				along
			});
			for (const cell of cells) {
				[this.spanFrom[cell], this.spanTo[cell]] = [arch.from, arch.to];
				for (let floor = Math.max(2, this.height[cell] + 1); floor < arch.from; floor++) this.owner[floor][cell] = -4;
			}
		});
	}
	/** Builds up what an arch ends on, and keeps it from being cut down again. */
	buildSupport(cells, floor) {
		this.buildUnder(cells, floor);
		for (const cell of this.withImages(cells)) this.support[cell] = Math.max(this.support[cell], floor);
	}
	/** Keeps a great tower's cells for rooms of its own, on all its floors. */
	addTower(tower) {
		this.forImages(tower.cells, (image) => {
			const [cells, turrets, stem] = [
				tower.cells.map(image),
				tower.turrets.map(image),
				tower.stem && tower.stem.map(image)
			];
			const { landing, stairs: [one, other] } = tower.climb;
			this.towers.push({
				...tower,
				cells,
				turrets,
				stem,
				climb: {
					landing: image(landing),
					stairs: [image(one), image(other)]
				}
			});
			for (const cell of cells) {
				const isCarried = stem !== null && !stem.includes(cell);
				if (isCarried) {
					[this.spanFrom[cell], this.spanTo[cell]] = [tower.from, tower.to];
					this.owner[tower.from - 1][cell] = -4;
				} else this.height[cell] = Math.max(this.height[cell], tower.to);
				for (let floor = stem && !isCarried ? tower.from - 1 : tower.from; floor <= tower.to; floor++) this.owner[floor][cell] = -5;
			}
			for (const cell of turrets) this.owner[tower.to + 1][cell] = -2;
		});
	}
	/** Lets the castle's own rooms have what was kept for them. */
	endReserve() {
		for (const owners of this.owner) owners.forEach((owner, cell) => {
			if (owner === -5) owners[cell] = -1;
		});
	}
	open(floor, one, other) {
		this.images.forEach((image, motion) => {
			const [from, to] = [image[one], image[other]];
			if (this.images.slice(0, motion).some((earlier) => earlier[one] === from && earlier[other] === to)) return;
			this.openings.push({
				floor,
				one: from,
				other: to
			});
		});
	}
	/** Opens a room's cells to each other. The room must have been added. */
	openInside(cells, floor) {
		const done = /* @__PURE__ */ new Set();
		for (const image of this.images) {
			const index = this.owner[floor][image[cells[0]]];
			if (this.images.length > 1 && done.has(index)) continue;
			done.add(index);
			const own = this.images.length > 1 ? this.rooms[index].cells : cells;
			own.forEach((one, i) => {
				for (const other of own.slice(i + 1)) {
					const [da, db] = [Math.abs(this.lattice.a(one) - this.lattice.a(other)), Math.abs(this.lattice.b(one) - this.lattice.b(other))];
					if (da + db === 1 || da === 1 && db === 1 && this.octagons.has(one) && this.octagons.has(other)) this.openings.push({
						floor,
						one,
						other
					});
				}
			});
		}
	}
};
/**
* Writes out a castle that was laid out as one half: each thing, then its mirror image. The new building has the
* mirror's two motions, so that what is added to it is still mirrored.
*/
function unfold(half, walls, mirror) {
	const { lattice, floors } = half;
	const whole = new Building(lattice, floors, half.mainFloors, MOTIONS.mirror);
	whole.namePlaces([Object.fromEntries(Object.keys(mirror).map((id) => [id, id])), mirror]);
	whole.inside.set(walls.inside);
	whole.curtain.set(walls.curtain);
	whole.channel.set(half.channel);
	whole.lowest = half.lowest;
	/** A cell of the half that was laid out: itself, or its image. */
	const inHalf = (cell) => lattice.b(cell) > 0 ? lattice.mirror(cell) : cell;
	const rooms = half.rooms.map(({ cells, place, connection, ...rest }) => {
		const add = (moved, name) => whole.rooms.push({
			...rest,
			cells: moved,
			place: place && name(place),
			connection: connection && {
				from: name(connection.from),
				to: name(connection.to)
			}
		}) - 1;
		const images = cells.map(lattice.mirror);
		if (cells.length === 0 || cells.some((cell) => lattice.b(cell) === 0)) {
			const index = add([...new Set(cells.flatMap((cell, i) => [cell, images[i]]))], (id) => id);
			return [index, index];
		}
		return [add(cells, (id) => id), add(images, (id) => mirror[id])];
	});
	for (const { floor, one, other } of half.openings) {
		whole.openings.push({
			floor,
			one,
			other
		});
		const [from, to] = [lattice.mirror(one), lattice.mirror(other)];
		if (from !== one || to !== other) whole.openings.push({
			floor,
			one: from,
			other: to
		});
	}
	for (const stair of half.stairs) {
		whole.stairs.push({
			...stair,
			room: rooms[stair.room][0]
		});
		if (rooms[stair.room][1] !== rooms[stair.room][0]) whole.stairs.push({
			...stair,
			room: rooms[stair.room][1],
			cell: lattice.mirror(stair.cell),
			...stair.over && stair.arrives !== void 0 ? {
				arrives: lattice.mirror(stair.arrives),
				over: stair.over.map(lattice.mirror)
			} : {}
		});
	}
	const both = (cells) => [cells.slice(), cells.map(lattice.mirror)];
	for (const arch of half.arches) for (const cells of both(arch.cells)) whole.arches.push({
		...arch,
		cells
	});
	for (const tower of half.towers) {
		const [turrets, stems] = [both(tower.turrets), both(tower.stem ?? [])];
		both(tower.cells).forEach((cells, i) => {
			const own = (cell) => i === 0 ? cell : lattice.mirror(cell);
			const { landing, stairs: [one, other] } = tower.climb;
			whole.towers.push({
				...tower,
				cells,
				turrets: turrets[i],
				stem: tower.stem && stems[i],
				climb: {
					landing: own(landing),
					stairs: [own(one), own(other)]
				}
			});
		});
	}
	for (const stairwell of half.stairwells) {
		const landings = both(stairwell.landings);
		both(stairwell.cells).forEach((cells, i) => whole.stairwells.push({
			...stairwell,
			cells,
			landings: landings[i],
			rooms: stairwell.rooms.map((room) => rooms[room][i])
		}));
	}
	for (const room of half.unhung) for (const index of rooms[room]) whole.unhung.add(index);
	for (const [from, to] of [[half.octagons, whole.octagons], [half.squares, whole.squares]]) for (const cell of from) to.add(cell).add(lattice.mirror(cell));
	for (let cell = 0; cell < lattice.count; cell++) {
		const from = inHalf(cell);
		const isShared = half.blocked[from] === 0;
		whole.blocked[cell] = half.blocked[from];
		if (isShared) {
			whole.height[cell] = half.height[from];
			whole.spanFrom[cell] = half.spanFrom[from];
			whole.spanTo[cell] = half.spanTo[from];
			whole.support[cell] = half.support[from];
			whole.inside[cell] = half.inside[from];
		}
		for (let floor = 1; floor <= floors; floor++) {
			const owner = half.owner[floor][from];
			whole.owner[floor][cell] = !isShared ? floor === 1 && half.owner[1][from] === -4 && half.channel[from] ? -4 : floor <= walls.curtain[cell] ? -2 : -1 : owner < 0 ? owner : rooms[owner][cell === from ? 0 : 1];
		}
	}
	return whole;
}
/** The channel a castle has, if its site has one. Which way it is crossed goes by the seed alone, not by the attempt. */
function channelFor({ siteKind, scales }, seed, isRound) {
	if (siteKind !== "river" && siteKind !== "gorge") return null;
	return {
		kind: siteKind,
		lowest: siteKind === "river" ? 2 : 1,
		keepOnBridge: isRound || scales > 1 || createRng(seed ^ 7019886)() < .5
	};
}
/** The way the channel runs in every plan: across the way in through the gate, which is the diagonal x = y. */
var CHANNEL_ANGLE = 3 * Math.PI / 4;
var isInChannel = (lattice, cell) => Math.abs(lattice.a(cell)) <= 2;
/** The cells over the channel that carry the castle: not where there is only a corridor's own narrow bridge, or nothing. */
function carriedCells(building, lowest) {
	const { owner, lattice, rooms } = building;
	return Array.from({ length: lattice.count }, (_, cell) => cell).filter((cell) => {
		if (!building.channel[cell]) return false;
		const isBuilt = (floor) => owner[floor][cell] === -2 || owner[floor][cell] >= 0 && rooms[owner[floor][cell]].kind !== "bridge";
		return isBuilt(lowest) || owner[lowest][cell] >= 0 && isBuilt(lowest + 1);
	});
}
/** Cells joined side by side, in groups. */
function joined(lattice, cells) {
	const left = new Set(cells);
	return cells.flatMap((first) => {
		if (!left.delete(first)) return [];
		const group = [first];
		for (const cell of group) for (const n of lattice.neighbours[cell]) if (left.delete(n)) group.push(n);
		return [group];
	});
}
/**
* Where piers stand in the channel under a group of cells. Along each side of the group, and in rows between, there is
* one at every end that does not lie on a bank, and more between so that no arch is too long. What goes all the way
* across needs one row only, in midstream.
*/
function piersInChannel(lattice, cells) {
	const group = new Set(cells);
	const reach = 2;
	const bs = cells.map(lattice.b);
	const [first, last] = [Math.min(...bs), Math.max(...bs)];
	/** Which rows of a column are carried, as text, to tell where that changes. */
	const profile = (b) => Array.from({ length: 5 }, (_, i) => group.has(lattice.at(i - reach, b)) ? "1" : "0").join("");
	const at = (a, b) => {
		const [[x, y], [s, t], [p, q]] = [
			centreOf(lattice, lattice.at(0, 0)),
			centreOf(lattice, lattice.at(1, 0)),
			centreOf(lattice, lattice.at(0, 1))
		];
		return [x + (s - x) * a + (p - x) * b, y + (t - y) * a + (q - y) * b];
	};
	const piers = /* @__PURE__ */ new Map();
	/** The piers on a line across the channel, for the rows carried beside it. Rows are cells, and piers stand between cells or in the middle of one. */
	const row = (rows, line) => {
		for (const { 0: run, index } of rows.matchAll(/1+/g)) {
			const [from, to] = [index - reach - .5, index - reach - .5 + run.length];
			const spans = Math.ceil((to - from) / 3);
			for (let i = 0; i <= spans; i++) {
				const a = from + (to - from) * i / spans;
				if (Math.abs(a) < 2.5) piers.set(`${a.toFixed(2)} ${line.toFixed(2)}`, at(a, line));
			}
		}
	};
	const either = (one, other) => [...one].map((carried, i) => carried === "1" || other[i] === "1" ? "1" : "0").join("");
	for (let start = first; start <= last;) {
		let end = start;
		while (end < last && profile(end + 1) === profile(start)) end++;
		const bays = Math.ceil((end - start + 1) / 3);
		for (let i = 1; i < bays; i++) row(profile(start), start - .5 + (end - start + 1) * i / bays);
		row(either(profile(start - 1), profile(start)), start - .5);
		if (end === last) row(profile(end), end + .5);
		start = end + 1;
	}
	return [...piers.values()];
}
// ../edsaperia/castle/src/topology/criticalStops.ts
/** Stops that are not rooms of their own on a path: its two ends, and those that are found on the finished plan. */
var FOUND = /* @__PURE__ */ new Set([
	"gate hall",
	"crown room",
	"court",
	"way",
	"wall-walk",
	"cellar",
	"dungeon",
	"cloister",
	"strongroom"
]);
var ON_GROUND = /* @__PURE__ */ new Set([
	"gate hall",
	"court",
	"store room",
	"cellar",
	"dungeon",
	"cloister",
	"strongroom"
]);
/** Rooms that nobody walks through on the way to another. They stand beside the path. */
var BESIDE_THE_WAY = /* @__PURE__ */ new Set([
	"chapel",
	"bath room",
	"best bedchamber"
]);
/** The floors of each height, lowest first. */
function floorsOf(height, floors) {
	if (height === "ground") return [1];
	if (height === "top") return [floors];
	const between = Array.from({ length: Math.max(0, floors - 2) }, (_, i) => i + 2);
	if (between.length === 0) return [height === "low" ? 1 : floors];
	const half = Math.ceil(between.length / 2);
	return height === "low" ? between.slice(0, half) : between.slice(between.length - half);
}
var climbs = (climb, from, to) => climb === "level" ? from === to : climb === "up" ? to > from : to < from;
/**
* The floor of each stop of one of the crew: one of its height's, so that each way climbs as it is asked to, with as few
* floors between as can be.
*/
function floorsFor(stops, ways, floors) {
	/** For each floor a stop can be on, the least that the way there costs, and by which floor before. */
	let best = /* @__PURE__ */ new Map();
	stops.forEach((stop, i) => {
		const way = ways.find(({ from, to }) => i > 0 && from === stops[i - 1].id && to === stop.id);
		const choices = ON_GROUND.has(stop.purpose) ? [1] : stop.purpose === "crown room" ? [floors] : stop.purpose === "wall-walk" ? [2, 3].filter((floor) => floor <= floors) : (stop.wayIn === "from above" || stop.wayIn === "by a window") && floors > 1 ? floorsOf(stop.where.height === "ground" ? "high" : stop.where.height, floors) : floorsOf(stop.where.height, floors);
		const next = /* @__PURE__ */ new Map();
		for (const floor of choices) {
			const own = stop.where.near === "gate" ? floor * .1 : stop.where.near === "crown" ? -floor * .1 : stop.where.near === "the top of its height" ? -floor * 2 : stop.where.near === "the foot of its height" ? floor * 2 : 0;
			if (i === 0) next.set(floor, {
				cost: own,
				route: [floor]
			});
			for (const [from, { cost, route }] of best) {
				const total = cost + own + Math.abs(floor - from) + (way && !climbs(way.climb, from, floor) ? 20 : 0);
				if (total < (next.get(floor)?.cost ?? 1e400)) next.set(floor, {
					cost: total,
					route: [...route, floor]
				});
			}
		}
		best = next;
	});
	return [...best.values()].reduce((least, one) => one.cost < least.cost ? one : least, {
		cost: 1e400,
		route: []
	}).route;
}
/** The crossings that the floors of the stops allow: a stop on a floor that the other's way goes over, and which has a room of its own to walk through. */
function crossingsOf({ stops, ways, places = [] }, floors) {
	const paths = new Map(crewPaths({
		stops,
		ways
	}, floors).map((path) => [path.who, path]));
	const floorOf = new Map([...paths.keys()].flatMap((who) => {
		const own = stops.filter((stop) => stop.who === who);
		return floorsFor(own, ways, floors).map((floor, i) => [own[i].id, floor]);
	}));
	/** Of whoever is to look down into a place, the first stop on the floor above it that has a room of its own. */
	const above = ({ overlookedBy }, floor) => {
		const seen = overlookedBy === void 0 ? void 0 : paths.get(overlookedBy)?.stops.find((one) => one.floor === floor + 1 && !FOUND.has(one.stop.purpose) && one.stop.purpose !== "chapel");
		return seen ? { seenFrom: seen.stop.id } : {};
	};
	return places.flatMap((place) => {
		if (place.by.length < 2) return [];
		const [at, other] = place.by;
		const by = place.by.find((use) => "from" in use);
		const stop = "at" in at ? stops.find(({ id }) => id === at.at) : void 0;
		if (!stop || FOUND.has(stop.purpose)) return [];
		if (other && "at" in other) {
			const shared = stops.find(({ id }) => id === other.at);
			return FOUND.has(shared.purpose) || BESIDE_THE_WAY.has(shared.purpose) || floorOf.get(stop.id) !== floorOf.get(shared.id) ? [] : [{
				place,
				who: stop.who,
				through: shared.who,
				stop,
				floor: floorOf.get(stop.id),
				before: null,
				shared: shared.id,
				...above(place, floorOf.get(stop.id))
			}];
		}
		if (!by || !("from" in by) || BESIDE_THE_WAY.has(stop.purpose)) return [];
		const [floor, from, to] = [
			stop.id,
			by.from,
			by.to
		].map((id) => floorOf.get(id));
		if (floor < Math.min(from, to) || floor > Math.max(from, to)) return [];
		const on = paths.get(by.who).stops;
		const upper = from < to || from === to && on.findIndex(({ stop: { id } }) => id === by.from) < on.findIndex(({ stop: { id } }) => id === by.to) ? by.to : by.from;
		const next = on.some(({ stop: { id } }) => id === upper) && floorOf.get(upper) === floor ? upper : on.find((one) => one.floor > floor)?.stop.id ?? null;
		return [{
			place,
			who: stop.who,
			through: by.who,
			stop,
			floor,
			before: next,
			...above(place, floor)
		}];
	});
}
function crewPaths({ stops, ways }, floors) {
	return [...new Set(stops.map(({ who }) => who))].map((who) => {
		const own = stops.filter((stop) => stop.who === who);
		const at = floorsFor(own, ways, floors);
		const placed = own.map((stop, i) => ({
			stop,
			floor: at[i],
			i,
			isGoingUp: i > 0 && at[i - 1] !== at[i] ? at[i - 1] < at[i] : i + 1 < own.length ? (at.slice(i + 1).find((floor) => floor !== at[i]) ?? at[i] + 1) > at[i] : true
		}));
		const end = ({ stop: { purpose } }) => purpose === "gate hall" ? -1 : purpose === "crown room" ? 1 : 0;
		placed.sort((x, y) => x.floor - y.floor || end(x) - end(y) || (x.isGoingUp && y.isGoingUp ? x.i - y.i : y.i - x.i));
		const rooms = placed.filter(({ stop }) => !FOUND.has(stop.purpose));
		const [startsAtGate, endsAtCrown] = [own.some(({ purpose }) => purpose === "gate hall"), own.some(({ purpose }) => purpose === "crown room")];
		const order = placed.filter(({ stop }) => !FOUND.has(stop.purpose) || stop.purpose === "gate hall" || stop.purpose === "crown room").map(({ stop }) => stop);
		const orderOf = (id) => order.findIndex((stop) => stop.id === id);
		const loops = ways.filter(({ from, to, second }) => second && orderOf(from) >= 0 && orderOf(to) >= 0).map(({ from, to }) => {
			const [before, after] = [orderOf(from), orderOf(to)].sort((x, y) => x - y).map((i) => order[i]);
			return {
				before: before.purpose === "gate hall" ? null : before.id,
				after: after.purpose === "crown room" ? null : after.id
			};
		});
		const [lowest, highest] = [Math.min(...at), Math.max(...at)];
		return {
			who,
			stops: rooms.map(({ stop, floor }) => ({
				stop,
				floor
			})),
			from: lowest,
			to: highest,
			startsAtGate,
			isOverWall: own.some(({ purpose }) => purpose === "wall-walk"),
			endsAtCrown,
			loops
		};
	});
}
// ../edsaperia/castle/src/floorplan/floorPlan.ts
/** The room before the door of whoever is locked up: a gaoler's; or, where they are shut in their own room, the nursery. */
var isJail = ({ purpose }) => purpose === "dungeon" || purpose === "nursery";
/** Where they are themselves. */
var isCell = ({ purpose }) => purpose === "dungeon cell" || purpose === "own room";
/** Whether a room is a chamber that a route goes through, or a link between two of them: it stands for a part of the topology. */
var isWayThrough = ({ kind, place, connection }) => kind === "chamber" && Boolean(place || connection);
/** The wall of a great kitchen, and of the hall over it, that its hearth is to stand against, if there is one with open air behind it. */
var hearthWall = ({ critical }) => (critical?.places ?? []).flatMap((one) => one.given && one.under ? [{
	rooms: [one.rooms[0], one.under.room],
	wall: one.under.walls.find(({ isOutside }) => isOutside)
}] : [])[0];
// ../edsaperia/castle/src/floorplan/criticalAnswer.ts
/** Corridors one after another are passed as one. */
var CORRIDORS = /* @__PURE__ */ new Set([
	"corridor",
	"bridge",
	"wallWalk"
]);
/** The ways in through an outside wall of a high room. The dressing may choose a better window than this one to climb to (`src/castle/climbWindow.ts`). */
var HIGH_UP = /* @__PURE__ */ new Set(["by a window", "from above"]);
/** Not rooms to stop in. */
var NOT_STOPS = /* @__PURE__ */ new Set([
	...CORRIDORS,
	"stairTower",
	"straightStair",
	"stairwell",
	"courtyard",
	"gateHall",
	"topRoom"
]);
/** The plan as rooms and the ways between them. */
var RoomGraph = class {
	rooms;
	next = /* @__PURE__ */ new Map();
	constructor(plan) {
		this.rooms = new Map(plan.rooms.map((room) => [room.id, room]));
		const at = new Map(plan.rooms.flatMap((room) => Array.from({ length: room.floorsHigh }, (_, i) => room.cells.map((cell) => [`${room.floor + i} ${cell}`, room.id])).flat()));
		const join = (floor, one, other) => {
			const [a, b] = [at.get(`${floor} ${one}`), at.get(`${floor} ${other}`)];
			if (!a || !b || a === b) return;
			for (const [room, from, to, beyond] of [[
				a,
				one,
				other,
				b
			], [
				b,
				other,
				one,
				a
			]]) this.next.set(room, [...this.next.get(room) ?? [], {
				floor,
				from,
				to,
				room: beyond
			}]);
		};
		for (const { floor, between: [one, other] } of plan.openings) join(floor, one, other);
		for (const { bottom, top } of plan.stairs) {
			const [a, b] = [at.get(`${bottom.floor} ${bottom.cell}`), at.get(`${top.floor} ${top.cell}`)];
			if (!a || !b || a === b) continue;
			this.next.set(a, [...this.next.get(a) ?? [], {
				floor: bottom.floor,
				from: bottom.cell,
				to: top.cell,
				room: b
			}]);
			this.next.set(b, [...this.next.get(b) ?? [], {
				floor: top.floor,
				from: top.cell,
				to: bottom.cell,
				room: a
			}]);
		}
	}
	isCorridor(room) {
		return CORRIDORS.has(this.rooms.get(room).kind);
	}
	/** How many things are passed on the way from a room to each other, but the last. */
	passedTo(from) {
		const best = this.search(from, null, /* @__PURE__ */ new Set());
		return new Map([...best].map(([room, { before }]) => [room, before === null || before === from ? 0 : best.get(before).passed]));
	}
	/** The way from one room to another that passes the fewest things, but none of those shut. Nobody goes through the top room. */
	way(from, to, shut = /* @__PURE__ */ new Set()) {
		const best = this.search(from, to, shut);
		const end = best.get(to);
		if (!end) return null;
		const rooms = [];
		for (let at = to; at !== null; at = best.get(at).before) rooms.push(at);
		return {
			rooms: rooms.reverse(),
			passed: end.passed
		};
	}
	/** The same for getting out, which may start in the top room itself. */
	wayOut(from, to) {
		return from === to ? {
			rooms: [from],
			passed: 0
		} : this.way(from, to);
	}
	search(from, to, shut) {
		const best = /* @__PURE__ */ new Map([[from, {
			passed: 0,
			before: null
		}]]);
		const done = /* @__PURE__ */ new Set();
		for (let round = [from], passed = 0; round.length > 0; passed++) {
			const later = [];
			for (const here of round) {
				if (done.has(here) || best.get(here).passed !== passed) continue;
				done.add(here);
				if (here === to) continue;
				for (const { room } of this.next.get(here) ?? []) {
					if (done.has(room) || shut.has(room) || room !== to && this.rooms.get(room).kind === "topRoom") continue;
					const isSame = room === to || here !== from && this.isCorridor(here) && this.isCorridor(room);
					const own = passed + (isSame ? 0 : 1);
					if (own >= (best.get(room)?.passed ?? 1e400)) continue;
					best.set(room, {
						passed: own,
						before: here
					});
					(isSame ? round : later).push(room);
				}
			}
			round = later;
		}
		return best;
	}
};
/** So many passages of a kind are tried for a way. */
var NEAREST = 24;
var NONE$2 = {
	court: "No court can be reached.",
	cloister: "No cloister can be reached.",
	"wall-walk": "No stretch of wall-walk can be reached.",
	cellar: "The castle has no passage from underneath.",
	dungeon: "The castle has no place for a dungeon."
};
var cornerOf$1 = (cell) => cell.split(":")[1].split(",").map(Number);
/** The four cells side by side with one, as `src/grid/` names them. */
var besides = (cell) => {
	const [u, v] = cornerOf$1(cell);
	return [
		[1, 1],
		[1, -1],
		[-1, 1],
		[-1, -1]
	].map(([a, b]) => `${(u + a) % 2 === 0 ? "main" : "gap"}:${u + a},${v + b}`);
};
var farOut = (cell) => Math.hypot(...cornerOf$1(cell));
var octagonsOf = (plan) => new Set(completeCells(plan.floors[0].cuts).filter(({ shape }) => shape === "octagon").map(({ id }) => id));
/** How many cells it is from one to each other over these. */
function stepsFrom$1(from, cells) {
	const steps = /* @__PURE__ */ new Map([[from, 0]]);
	for (const here of steps.keys()) for (const next of besides(here)) if (cells.has(next) && !steps.has(next)) steps.set(next, steps.get(here) + 1);
	return steps;
}
var climbOf = (from, to) => from === to ? "level" : to > from ? "up" : "down";
/** What there is of each thing asked for. `dropped` says why some stops were given up before the castle was laid out. */
function answerCritical(plan, asked, topology, dropped) {
	const graph = new RoomGraph(plan);
	const [gateHall, topRoom] = ["gateHall", "topRoom"].map((kind) => plan.rooms.find((room) => room.kind === kind));
	const stopRooms = new Map(topology.places.flatMap(({ id, stop }) => stop ? [stop.id, ...stop.also ? [stop.also] : []].map((own) => [own, plan.rooms.find(({ place }) => place === id)]) : []));
	const found = /* @__PURE__ */ new Map();
	/** The floor that each stop was to be on, for those that are found. */
	const floorOf = new Map([...new Set(asked.stops.map(({ who }) => who))].flatMap((who) => {
		const own = asked.stops.filter((stop) => stop.who === who && !dropped.has(stop.id));
		const floors = floorsFor(own, asked.ways, topology.floors);
		return own.map(({ id }, i) => [id, floors[i]]);
	}));
	const taken = new Set([...stopRooms.values(), ...plan.rooms.filter((room) => isJail(room) || isCell(room) || room.purpose === "strongroom")].map(({ id }) => id));
	const neighboursOf = (stop) => {
		const own = asked.stops.filter(({ who }) => who === stop.who);
		const at = own.indexOf(stop);
		return [own[at - 1], own[at + 1]].map((one) => one && !dropped.has(one.id) ? found.get(one.id) : void 0);
	};
	const isTaken = /* @__PURE__ */ new Set([...plan.rooms.flatMap((room) => Array.from({ length: room.floorsHigh }, (_, i) => room.cells.map((cell) => `${room.floor + i} ${cell}`)).flat()), ...plan.floors.flatMap(({ floor, solid }) => solid.map((cell) => `${floor} ${cell}`))]);
	const octagons = octagonsOf(plan);
	/** The sides of a room that have only open air beyond them, wide enough to come in by. On the wall, only those away from the castle's middle. */
	const entriesOf = ({ kind, floor, cells }) => cells.filter((cell) => !octagons.has(cell)).flatMap((cell) => besides(cell).filter((beyond) => !octagons.has(beyond) && !isTaken.has(`${floor} ${beyond}`) && (kind !== "wallWalk" || farOut(beyond) > farOut(cell))).map((beyond) => ({
		cell,
		beyond
	})));
	for (const stop of asked.stops) {
		if (dropped.has(stop.id)) continue;
		const room = stop.purpose === "gate hall" ? gateHall : stop.purpose === "crown room" ? topRoom : stopRooms.get(stop.id);
		if (room) found.set(stop.id, room);
	}
	const under = plan.underground?.wayUnder;
	for (const stop of asked.stops) {
		if (dropped.has(stop.id) || found.has(stop.id)) continue;
		if (stop.wayIn === "underneath") {
			if (under && !taken.has(under.room)) {
				found.set(stop.id, plan.rooms.find(({ id }) => id === under.room));
				taken.add(under.room);
			}
			continue;
		}
		if (stop.purpose === "strongroom") {
			found.set(stop.id, plan.rooms.find(({ id }) => id === plan.strongroom?.room) ?? topRoom);
			continue;
		}
		if (stop.purpose === "dungeon") {
			const jail = plan.rooms.find(({ id }) => id === plan.dungeon?.room);
			if (jail) found.set(stop.id, jail);
			continue;
		}
		const shared = asked.places?.flatMap(({ by }) => by.some((use) => "at" in use && use.at === stop.id) ? by : []).map((use) => "at" in use ? found.get(use.at) : void 0).find((one) => one);
		if (shared) {
			found.set(stop.id, shared);
			continue;
		}
		const [before, after] = neighboursOf(stop);
		const from = before ?? after ?? gateHall;
		if (stop.purpose === "court" || stop.purpose === "cloister") {
			const [nearest] = plan.rooms.filter(({ kind, id }) => kind === (stop.purpose === "court" ? "courtyard" : "cloister") && !taken.has(id)).map((room) => ({
				room,
				way: graph.way(from.id, room.id)
			})).filter(({ way }) => way).sort((x, y) => x.way.passed - y.way.passed);
			if (nearest) found.set(stop.id, nearest.room);
		} else if (stop.purpose === "wall-walk") {
			const [nearest] = plan.rooms.filter(({ kind, id }) => kind === "wallWalk" && !taken.has(id)).map((room) => ({
				room,
				way: graph.way(room.id, from.id)
			})).filter(({ way }) => way).sort((x, y) => x.way.passed - y.way.passed);
			if (nearest) found.set(stop.id, nearest.room);
		} else if (stop.purpose === "way") {
			const far = [.../* @__PURE__ */ new Set([before ?? from, after ?? from])].map((one) => graph.passedTo(one.id));
			const isHighUp = HIGH_UP.has(stop.wayIn);
			const [nearest] = plan.rooms.filter(({ id, kind, floor }) => floor === floorOf.get(stop.id) && !taken.has(id) && !NOT_STOPS.has(kind) && far.every((passed) => passed.has(id))).filter((room) => !isHighUp || room.floor > 1 && entriesOf(room).some(({ beyond }) => !isTaken.has(`${room.floor - 1} ${beyond}`))).map((room) => ({
				room,
				by: far.reduce((sum, passed) => sum + passed.get(room.id) + (passed.get(room.id) < 2 ? 1.5 : 0), 0) + (room.place || room.connection ? 0 : 1)
			})).sort((x, y) => x.by - y.by || (x.room.id < y.room.id ? -1 : 1));
			if (nearest) found.set(stop.id, nearest.room);
		}
		const room = found.get(stop.id);
		if (room) taken.add(room.id);
	}
	const entries = /* @__PURE__ */ new Map();
	for (const { id, wayIn } of asked.stops) {
		const room = found.get(id);
		if (room && wayIn === "underneath") entries.set(id, {
			cell: under.cell,
			beyond: under.beyond
		});
		if (!room || wayIn !== "over the wall" && !HIGH_UP.has(wayIn)) continue;
		const next = neighboursOf(asked.stops.find((stop) => stop.id === id))[1];
		const first = next && graph.next.get(room.id)?.find(({ room: beyond }) => beyond === graph.way(room.id, next.id)?.rooms[1]);
		const steps = first ? stepsFrom$1(first.from, new Set(room.cells)) : /* @__PURE__ */ new Map();
		const far = ({ cell }) => Math.abs((steps.get(cell) ?? 99) - (wayIn === "over the wall" ? 3 : 1));
		const doors = new Set(plan.walkways.flatMap((one) => one.doors.filter(({ floor }) => floor === room.floor).map(({ between }) => between.join(" "))));
		const poor = ({ cell, beyond }) => (isTaken.has(`${room.floor - 1} ${beyond}`) ? 100 : 0) + (doors.has(`${cell} ${beyond}`) || doors.has(`${beyond} ${cell}`) ? 100 : 0);
		const [entry] = entriesOf(room).sort((x, y) => poor(x) - poor(y) || far(x) - far(y) || (x.cell + x.beyond < y.cell + y.beyond ? -1 : 1));
		if (entry) entries.set(id, entry);
		else found.delete(id);
	}
	/** A way by the room of a crossing that it was asked to lead through, never through any room twice. */
	function throughCrossing(way, from, to, guarded) {
		for (const { is, by } of asked.places ?? []) {
			if (is !== "crossing" || !by.some((use) => "from" in use && use.from === way.from && use.to === way.to)) continue;
			const at = by.flatMap((use) => "at" in use && found.has(use.at) ? [found.get(use.at).id] : [])[0];
			if (at === void 0 || at === from || at === to) continue;
			const into = graph.way(from, at, /* @__PURE__ */ new Set([...guarded, to]));
			const on = into && graph.way(at, to, /* @__PURE__ */ new Set([...guarded, ...into.rooms.slice(0, -1)]));
			if (into && on) return {
				rooms: [...into.rooms, ...on.rooms.slice(1)],
				passed: into.passed + 1 + on.passed
			};
		}
		return null;
	}
	/** The high bridges with a cell that one goes straight over, with nothing built under it: there is one for a way that wishes for it. */
	const highBridges = !asked.ways.some(({ hasBridge }) => hasBridge) ? [] : plan.rooms.filter(({ kind, floor, cells }) => kind === "bridge" && floor > 1 && cells.some((cell) => {
		if (octagons.has(cell) || isTaken.has(`${floor - 1} ${cell}`)) return false;
		const [u, v] = cornerOf$1(cell);
		const beyond = new Set(plan.openings.flatMap(({ floor: on, between: [one, other] }) => on !== floor ? [] : one === cell ? [cornerOf$1(other).join()] : other === cell ? [cornerOf$1(one).join()] : []));
		return [...beyond].some((one) => {
			const [a, b] = one.split(",").map(Number);
			return beyond.has([2 * u - a, 2 * v - b].join());
		});
	}));
	/** The way that passes the fewest things over one of those, never through any room twice. */
	function overBridge({ mostRooms }, from, to, guarded) {
		let best = null;
		for (const { id } of highBridges) {
			const into = graph.way(from, id, /* @__PURE__ */ new Set([...guarded, to]));
			const on = into && graph.way(id, to, /* @__PURE__ */ new Set([...guarded, ...into.rooms.slice(0, -1)]));
			const passed = into && on ? into.passed + 1 + on.passed : 1e400;
			if (into && on && passed <= mostRooms && passed < (best?.passed ?? 1e400)) best = {
				rooms: [...into.rooms, ...on.rooms.slice(1)],
				passed
			};
		}
		return best;
	}
	/**
	* The shortest way by passages of the kinds it asks for, in that order, through no room twice; and the kinds that it goes
	* without. A passage counts as one thing passed.
	*/
	function byPassages({ kinds = [], mostRooms }, from, to, guarded) {
		const { passages = [] } = plan;
		const without = kinds.filter((kind) => !passages.some((one) => one.kind === kind)).map((kind) => ({
			kind,
			why: "The castle has no such passage."
		}));
		const wanted = kinds.filter((kind) => passages.some((one) => one.kind === kind));
		if (!wanted.length) return {
			way: null,
			without
		};
		const [first] = wanted;
		const round = wanted.length === 1 && passages.some((one) => one.kind === first && one.past) ? graph.way(from, to, guarded) : null;
		if (round && round.passed <= mostRooms) {
			const at = (one) => round.rooms.findIndex((room, i) => [[one.from, one.to], [one.to, one.from]].some(([a, b]) => a.room === room && b.room === round.rooms[i + 1]));
			const one = passages.find((own) => own.kind === first && own.past && at(own) >= 0);
			if (one) return {
				way: {
					...round,
					stretches: [{
						kind: first,
						passage: one.id,
						after: at(one),
						...one.from.room === round.rooms[at(one)] ? {} : { isBackwards: true }
					}]
				},
				without
			};
			return {
				way: null,
				without: [...without, {
					kind: first,
					why: "No door on the way has one round it."
				}]
			};
		}
		const [there, back] = [graph.passedTo(from), graph.passedTo(to)];
		const about = ({ from: { room: a }, to: { room: b } }) => Math.min((there.get(a) ?? 1e400) + (back.get(b) ?? 1e400), (there.get(b) ?? 1e400) + (back.get(a) ?? 1e400));
		const near = new Map([...new Set(wanted)].map((kind) => [kind, passages.filter((one) => one.kind === kind).map((one) => ({
			one,
			by: about(one)
		})).filter(({ by }) => by <= mostRooms).sort((x, y) => x.by - y.by).slice(0, NEAREST).map(({ one }) => one)]));
		const on = (so, left) => {
			const here = so.rooms.at(-1);
			const been = /* @__PURE__ */ new Set([...guarded, ...so.rooms.slice(0, -1)]);
			const go = (end, shut) => end === here ? {
				rooms: [here],
				passed: 0
			} : shut.has(end) ? null : graph.way(here, end, shut);
			if (!left.length) {
				const last = go(to, been);
				return last && {
					...so,
					rooms: [...so.rooms, ...last.rooms.slice(1)],
					passed: so.passed + last.passed
				};
			}
			const [kind, ...rest] = left;
			return near.get(kind).filter((one) => !so.stretches.some(({ passage }) => passage === one.id)).flatMap((one) => [{
				one,
				ends: [one.from.room, one.to.room],
				isBackwards: false
			}, ...one.isOneWay ? [] : [{
				one,
				ends: [one.to.room, one.from.room],
				isBackwards: true
			}]]).reduce((best, { one, ends: [near, far], isBackwards }) => {
				const into = go(near, /* @__PURE__ */ new Set([...been, ...near === to ? [] : [to]]));
				if (!into) return best;
				const rooms = [...so.rooms, ...into.rooms.slice(1)];
				if (far !== near && (rooms.includes(far) || guarded.has(far))) return best;
				const taken = {
					kind,
					passage: one.id,
					after: rooms.length - 1,
					...isBackwards ? { isBackwards } : {}
				};
				const passed = so.passed + into.passed + Number(near !== here && near !== to) + 1;
				const whole = on({
					rooms: far === near ? rooms : [...rooms, far],
					passed: passed + Number(far !== near && far !== to),
					stretches: [...so.stretches, taken]
				}, rest);
				return whole && (!best || whole.passed < best.passed) ? whole : best;
			}, null);
		};
		const way = on({
			rooms: [from],
			passed: 0,
			stretches: []
		}, wanted);
		if (way && way.passed <= mostRooms) return {
			way,
			without
		};
		const why = way ? `The way by it passes ${way.passed} things, more than ${mostRooms}.` : "There is no way between the two that goes by it.";
		return {
			way: null,
			without: [...without, ...wanted.map((kind) => ({
				kind,
				why
			}))]
		};
	}
	const forks = [];
	const answerWay = (way) => {
		const not = (why) => ({
			asked: way,
			given: false,
			why
		});
		const [from, to] = [found.get(way.from), found.get(way.to)];
		if (!from || !to) return not("One of its two stops was not given.");
		const guarded = new Set([from, to].includes(gateHall) ? [] : [gateHall.id]);
		const round = graph.way(from.id, to.id, guarded);
		const through = throughCrossing(way, from.id, to.id, guarded);
		const bridge = way.hasBridge && !through ? overBridge(way, from.id, to.id, guarded) : null;
		const { way: passing, without } = bridge ? {
			way: null,
			without: (way.kinds ?? []).map((kind) => ({
				kind,
				why: "It goes over a high bridge instead."
			}))
		} : byPassages(way, from.id, to.id, guarded);
		const first = bridge ?? passing ?? (through && through.passed <= way.mostRooms ? through : round && round.passed <= way.mostRooms ? round : graph.way(from.id, to.id));
		const lacking = without.length ? { without } : {};
		if (!first) return not("There is no way between the two but through the top room.");
		const isToVault = asked.stops.find(({ id }) => id === way.to).purpose === "strongroom";
		if (first.passed > way.mostRooms && !isToVault) return not(`It passes ${first.passed} things, more than ${way.mostRooms}.`);
		if (![way.from, way.to].some((id) => ["dungeon", "strongroom"].includes(asked.stops.find((stop) => stop.id === id).purpose)) && !["over the wall", "underneath"].includes(asked.stops.find(({ id }) => id === way.from).wayIn ?? "") && climbOf(from.floor, to.floor) !== way.climb) return not(`It goes from floor ${from.floor} to floor ${to.floor}.`);
		first.rooms.slice(0, -1).forEach((id, i) => {
			if (passing?.stretches.some((one) => one.after === i)) return;
			const [before, after] = [first.rooms[i - 1], first.rooms[i + 1]];
			const ways = graph.next.get(id);
			const take = ways.find(({ room }) => room === after);
			const others = ways.filter(({ room }) => room !== after && room !== before);
			const onFloor = ({ from: here, to: there, room }) => ({
				from: here,
				to: there,
				room
			});
			if (others.length > 0) forks.push({
				way: {
					from: way.from,
					to: way.to
				},
				room: id,
				floor: take.floor,
				take: onFloor(take),
				not: others.map(onFloor)
			});
		});
		if (!way.second) return {
			asked: way,
			given: true,
			...first,
			...lacking
		};
		const shut = /* @__PURE__ */ new Set([...first.rooms.slice(1, -1), ...guarded]);
		for (const [end, beside] of [[from, first.rooms[1]], [to, first.rooms.at(-2)]]) if (new Set(graph.next.get(end.id).map(({ room }) => room)).size === 1) shut.delete(beside);
		const second = graph.way(from.id, to.id, shut);
		const answer = !second || first.rooms.length <= 2 ? {
			given: false,
			why: "There is no second way that shares no room with the first."
		} : second.passed > way.second.mostRooms ? {
			given: false,
			why: `The second way passes ${second.passed} things, more than ${way.second.mostRooms}.`
		} : {
			given: true,
			...second
		};
		return {
			asked: way,
			given: true,
			...first,
			...lacking,
			second: answer
		};
	};
	/**
	* One gets out over the wall wherever somebody got in there, and by a window only if one came in by it. With its walks to be
	* short, and somebody sprung who knows the castle from below, the secret passage is a way out for everybody.
	*/
	function findWaysOut() {
		const places = asked.stops.flatMap(({ id, who, wayIn }) => entries.has(id) ? [{
			who,
			by: wayIn,
			room: found.get(id).id
		}] : []);
		const passage = plan.recipe.shortWalks && plan.recipe.frees !== null ? under?.room : void 0;
		const lastOf = /* @__PURE__ */ new Map();
		for (const stop of asked.stops) if (stop.round !== void 0 && found.has(stop.id)) lastOf.set(`${stop.who} ${stop.round}`, stop);
		return [...lastOf.values()].flatMap(({ id, who, round }) => {
			const from = found.get(id).id;
			const outs = [
				{
					by: "gate",
					room: gateHall.id
				},
				...places.filter((one) => one.by === "over the wall" || one.who === who),
				...passage ? [{
					by: "underneath",
					room: passage
				}] : []
			].flatMap(({ by, room }) => {
				const way = graph.wayOut(from, room);
				return way ? [{
					who,
					round,
					from: id,
					by,
					...way
				}] : [];
			});
			return outs.length ? [outs.reduce((least, one) => one.passed < least.passed ? one : least)] : [];
		});
	}
	const ways = asked.ways.map(answerWay);
	/** An open stairwell is there if whoever was to come through it goes all the way up it, or down. Its rooms are its landings, in the order of its floors. */
	function answerStairwell(place, not) {
		const routes = place.by.map((use) => ways.find(({ asked: { from, to } }) => "from" in use && from === use.from && to === use.to));
		if (!routes.every((way) => way?.given)) return not("A way of somebody who was to come there was not given.");
		const rooms = routes.map((way) => way.rooms);
		for (const { from, to, landings, cells } of plan.stairwells) {
			const own = landings.map((cell, i) => plan.rooms.find((room) => room.floor === from + i && room.cells.includes(cell)));
			if (to - from + 1 < (place.least?.high ?? 1) || !rooms.every((way) => own.every(({ id }) => way.includes(id)))) continue;
			const doorTo = (landing, other) => {
				const step = graph.next.get(landing)?.find((one) => one.room === other);
				return step ? {
					from: step.from,
					to: step.to,
					room: step.room
				} : null;
			};
			const by = rooms.map((way, i) => {
				const [first, last] = [own[0].id, own.at(-1).id].sort((a, b) => way.indexOf(a) - way.indexOf(b));
				return {
					who: place.by[i].who,
					in: doorTo(first, way[way.indexOf(first) - 1]),
					out: doorTo(last, way[way.indexOf(last) + 1])
				};
			});
			return {
				asked: place,
				given: true,
				rooms: own.map(({ id }) => id),
				floor: from,
				by,
				offers: {
					...offersOf(plan, own[0], octagons),
					cells: cells.length,
					squares: [3, 3],
					high: to - from + 1
				}
			};
		}
		return not("Their way does not go up an open stairwell so high.");
	}
	/** A place is there only if all who were to come there do: each at their stop in it, or on a way that goes through it. */
	function answerPlace(place) {
		const not = (why) => ({
			asked: place,
			given: false,
			why
		});
		if (place.is === "stairwell") return answerStairwell(place, not);
		const routes = place.by.map((use) => "at" in use ? void 0 : ways.find(({ asked: { from, to } }) => from === use.from && to === use.to));
		const at = place.by.map((use) => "at" in use ? found.get(use.at)?.id : void 0);
		if (place.by.some((use, i) => "at" in use ? !at[i] : !routes[i]?.given)) return not("A stop or a way of somebody who was to come there was not given.");
		const rooms = plan.rooms.filter(({ id }) => place.by.every((use, i) => "at" in use ? at[i] === id : routes[i].rooms.includes(id)) && (place.is === "cloister" || !NOT_STOPS.has(plan.rooms.find((room) => room.id === id).kind)));
		if (!rooms.length) return not("Their ways do not meet.");
		const answers = rooms.map((room) => ({
			room,
			offers: offersOf(plan, room, octagons)
		}));
		const [wide, long] = [...place.least?.squares ?? [0, 0]].sort((x, y) => x - y);
		const isWide = ([least, most]) => least >= wide && most >= long;
		const fit = answers.find(({ room, offers: { squares, high, overlookedFrom } }) => (isWide(squares) || place.is !== "crossing" && isWide(offersOf(plan, room, /* @__PURE__ */ new Set()).squares)) && high >= (place.least?.high ?? 1) && (!place.least?.isOverlooked || overlookedFrom.length > 0));
		if (!fit) return not("The room where they meet is smaller than was asked for.");
		if (place.is === "hall over water" && !fit.offers.isOverWater) return not("It is over no water.");
		const { room, offers } = fit;
		const doorTo = (other) => {
			const step = other === void 0 ? void 0 : graph.next.get(room.id)?.find((one) => one.room === other);
			return step ? {
				from: step.from,
				to: step.to,
				room: step.room
			} : null;
		};
		const by = place.by.map((use, i) => {
			const [into, out] = "at" in use ? [ways.find(({ asked: { to } }) => to === use.at), ways.find(({ asked: { from } }) => from === use.at)] : [routes[i], routes[i]];
			const [before, after] = [into, out].map((way) => way?.given ? way.rooms : []);
			return {
				who: use.who,
				in: doorTo(before[before.indexOf(room.id) - 1]),
				out: after.includes(room.id) ? doorTo(after[after.indexOf(room.id) + 1]) : null
			};
		});
		const under = place.is === "great kitchen" ? hallOver(plan, room) : void 0;
		return {
			asked: place,
			given: true,
			rooms: [room.id],
			floor: room.floor,
			by,
			offers,
			...under ? { under } : {}
		};
	}
	return {
		stops: asked.stops.map((stop) => {
			const room = found.get(stop.id);
			const entry = entries.get(stop.id);
			return room ? {
				asked: stop,
				given: true,
				room: room.id,
				floor: room.floor,
				...entry ? { entry } : {}
			} : {
				asked: stop,
				given: false,
				why: dropped.get(stop.id) ?? NONE$2[stop.purpose] ?? (HIGH_UP.has(stop.wayIn) ? "Its room has no wall to the open air." : "There is no room for it on that floor.")
			};
		}),
		ways,
		forks,
		waysOut: findWaysOut(),
		...asked.places ? { places: asked.places.map(answerPlace) } : {},
		meetings: findMeetings(plan, topology)
	};
}
/** What a room has to offer, measured from the plan. */
function offersOf(plan, { id, floor, floorsHigh, rises = 0, cells, openToSky }, octagons = octagonsOf(plan)) {
	const isSquare = (cell) => !octagons.has(cell) && besides(cell).every((one) => !octagons.has(one));
	const at = (cell) => {
		const [u, v] = cornerOf$1(cell);
		return [(u + v) / 2, (u - v) / 2];
	};
	const own = new Set(cells.filter(isSquare).map((cell) => at(cell).join()));
	let squares = [0, 0];
	for (const corner of own) {
		const [a, b] = corner.split(",").map(Number);
		let narrowest = 1e400;
		for (let deep = 0; own.has([a + deep, b].join()); deep++) {
			let wide = 0;
			while (wide < narrowest && own.has([a + deep, b + wide].join())) wide++;
			narrowest = wide;
			const [least, most] = [Math.min(deep + 1, wide), Math.max(deep + 1, wide)];
			if (least * most > squares[0] * squares[1] || least * most === squares[0] * squares[1] && least > squares[0]) squares = [least, most];
		}
	}
	const overlookedFrom = [...new Set(plan.walkways.filter(({ over, floor: on }) => over === id && on > floor).flatMap(({ doors }) => doors.flatMap(({ floor: on, between: [inner] }) => plan.rooms.filter((room) => room.id !== id && on >= room.floor && on < room.floor + room.floorsHigh && room.cells.includes(inner)).map((room) => room.id))))];
	return {
		cells: cells.length,
		squares,
		high: floorsHigh + rises,
		isOpenToSky: openToSky,
		isOverWater: cells.some((cell) => plan.channel?.cells.includes(cell)),
		overlookedFrom
	};
}
/** The great hall over a kitchen, and the walls that both have. */
function hallOver(plan, { floor, cells }) {
	const hall = plan.rooms.find((room) => (room.purpose === "great hall" || room.kind === "greatHall") && room.floor === floor + 1 && room.cells.some((cell) => cells.includes(cell)));
	if (!hall) return void 0;
	const doors = new Set(plan.openings.flatMap(({ floor: on, between }) => [between, [...between].reverse()].map((two) => `${on} ${two.join(" ")}`)));
	const open = (on, cell) => plan.rooms.every((room) => room.openToSky || on < room.floor || on >= room.floor + room.floorsHigh || !room.cells.includes(cell)) && !plan.floors[on - 1]?.solid.includes(cell);
	const storeys = Array.from({ length: hall.floorsHigh }, (_, i) => hall.floor + i);
	const walls = hall.cells.filter((cell) => cells.includes(cell)).flatMap((cell) => besides(cell).filter((beyond) => !cells.includes(beyond) && !hall.cells.includes(beyond) && ![floor, ...storeys].some((on) => doors.has(`${on} ${cell} ${beyond}`))).map((beyond) => ({
		cell,
		beyond,
		isOutside: storeys.every((on) => open(on, beyond))
	})));
	return {
		room: hall.id,
		walls
	};
}
/** Rooms that join the paths of two of the crew: a destination room with a way in from each, or a room on a link. */
function findMeetings(plan, { crew = [], paths, connections }) {
	const whose = new Map(crew.flatMap(({ who, path, from, to }) => paths[path].slice(1, -1).map((id) => [id, {
		who,
		from,
		to
	}])));
	const isWalked = (id, floor) => {
		const own = whose.get(id);
		return own !== void 0 && floor >= own.from && floor <= own.to;
	};
	return plan.rooms.flatMap(({ id, kind, floor, place, connection }) => {
		const ends = kind === "destinationRoom" && place !== null && !whose.has(place) ? connections.flatMap(({ from, to }) => from === place ? [to] : to === place ? [from] : []) : kind === "chamber" && connection !== null ? [connection.from, connection.to] : [];
		const met = [...new Set(ends.filter((end) => isWalked(end, floor)).map((end) => whose.get(end).who))];
		return met.length === 2 ? [{
			who: [met[0], met[1]],
			room: id,
			floor
		}] : [];
	});
}
// ../edsaperia/castle/src/recipe/criticalRoute.ts
/** What a stop's room is for. `way` is any room that the route goes through, and `court` a court. A `wall-walk` and a `cellar` are where a way in leads, and the `dungeon` is where somebody is locked up. */
var STOP_PURPOSES = [
	"gate hall",
	"crown room",
	"kitchen",
	"chapel",
	"library",
	"great hall",
	"stables",
	"guard room",
	"games room",
	"study",
	"bath room",
	"portrait gallery",
	"best bedchamber",
	"court",
	"way",
	"store room",
	"wall-walk",
	"cellar",
	"dungeon",
	"bell tower",
	"cloister",
	"mill",
	"strongroom"
];
/** How one of the crew gets into the castle, other than by the gate. */
var WAYS_IN = [
	"over the wall",
	"by a window",
	"from above",
	"in a chest",
	"underneath"
];
var ROOM_OF = {
	"over the wall": "wall-walk",
	"by a window": null,
	"from above": null,
	"in a chest": "store room",
	underneath: "cellar"
};
/** The same ask with what each way in means for its stop's room. */
var withWaysIn = ({ stops, ways, dungeon, places }) => ({
	ways,
	...places ? { places } : {},
	...dungeon ? { dungeon } : {},
	stops: stops.map((stop) => stop.wayIn && ROOM_OF[stop.wayIn] ? {
		...stop,
		purpose: ROOM_OF[stop.wayIn]
	} : stop)
});
/**
* How a stretch of a way is gone along (#273): on foot, or crept (round a room, behind a guard), balanced (along a beam or a
* ledge), climbed, crawled (in a pipe or a crack), forced (through what has to be broken or shoved), or over the roofs.
*/
var WAY_KINDS = [
	"walked",
	"crept",
	"balanced",
	"climbed",
	"crawled",
	"forced",
	"over"
];
/** What a place can be asked for as: a room where the ways of two of the crew cross, a castle's own grand feature (#213), or the mill of one by a river, with a wall on the water. */
var PLACE_KINDS = [
	"crossing",
	"great hall",
	"great tower",
	"cloister",
	"stairwell",
	"hall over water",
	"great kitchen",
	"mill"
];
/** Why a critical route can't be read. What only can't be given is no reason: that is left out, and the castle says so. */
function criticalRefusals(route) {
	if (route === null) return [];
	const { stops, ways } = route;
	if (!Array.isArray(stops) || !Array.isArray(ways)) return ["A critical route needs a list of stops and a list of ways."];
	const refusals = [];
	const byId = /* @__PURE__ */ new Map();
	for (const stop of stops) {
		if (byId.has(stop.id)) refusals.push(`Two stops of the critical route are called "${stop.id}".`);
		byId.set(stop.id, stop);
		if (!STOP_PURPOSES.includes(stop.purpose)) refusals.push(`The critical route's stop "${stop.id}" is for "${stop.purpose}", which no room is.`);
		if (stop.wayIn !== void 0 && !WAYS_IN.includes(stop.wayIn)) refusals.push(`The critical route's stop "${stop.id}" is come in to "${stop.wayIn}", which is no way in.`);
		if (![
			"ground",
			"low",
			"high",
			"top"
		].includes(stop.where?.height)) refusals.push(`The critical route's stop "${stop.id}" has no height: "ground", "low", "high" or "top".`);
	}
	const last = /* @__PURE__ */ new Map();
	for (const { id, who, round } of stops) {
		if (round === void 0) continue;
		if (!Number.isInteger(round) || round < 1) refusals.push(`The critical route's stop "${id}" is in round ${round}. Rounds are 1, 2, 3 and so on.`);
		else if (round < (last.get(who) ?? 1)) refusals.push(`The critical route's stop "${id}" is in round ${round}, after one of round ${last.get(who)}.`);
		else last.set(who, round);
	}
	for (const { from, to, kinds = [] } of ways) {
		for (const kind of kinds) if (kind === "walked" || !WAY_KINDS.includes(kind)) refusals.push(`The critical route's way from "${from}" to "${to}" has a stretch that is "${kind}", which is no kind of passage.`);
		const [one, other] = [byId.get(from), byId.get(to)];
		if (!one || !other) refusals.push(`The critical route has a way from "${from}" to "${to}", and one of them is no stop.`);
		else if (one.who !== other.who) refusals.push(`The critical route has a way from "${from}" to "${to}", which are stops of two of the crew.`);
	}
	const { places = [] } = route;
	if (!Array.isArray(places)) return [...refusals, "The places of a critical route are a list."];
	const called = /* @__PURE__ */ new Set();
	for (const { id, is, by, where, least, overlookedBy, wants } of places) {
		const refuse = (why) => refusals.push(`The critical route's place "${id}" ${why}.`);
		if (called.has(id)) refusals.push(`Two places of the critical route are called "${id}".`);
		called.add(id);
		if (!PLACE_KINDS.includes(is)) refuse(`is a "${is}", which no place is`);
		if (![
			"ground",
			"low",
			"high",
			"top"
		].includes(where?.height)) refuse("has no height: \"ground\", \"low\", \"high\" or \"top\"");
		if (!Array.isArray(by) || !by.length) refuse("has nobody who comes there");
		else for (const use of by) if ("at" in use) {
			if (byId.get(use.at)?.who !== use.who) refuse(`is to have ${use.who}'s stop "${use.at}", and there is none`);
		} else if (byId.get(use.from)?.who !== use.who || !ways.some(({ from, to }) => from === use.from && to === use.to)) refuse(`is on ${use.who}'s way from "${use.from}" to "${use.to}", and there is none`);
		if (is === "crossing" && Array.isArray(by) && new Set(by.map(({ who }) => who)).size < 2) refuse("is a crossing, which takes two of the crew");
		if (overlookedBy !== void 0 && !stops.some(({ who }) => who === overlookedBy)) refuse(`is to be looked down into by ${overlookedBy}, who has no stops`);
		if (wants?.aside !== void 0 && (!Number.isInteger(wants.aside) || wants.aside < 1)) refuse("wants squares off the ways that are no whole number of them");
		const sides = [...least?.squares ?? [1, 1], least?.high ?? 1];
		if (sides.length !== 3 || sides.some((side) => !Number.isInteger(side) || side < 1)) refuse("asks for less than nothing: its squares are two whole numbers, and its height is one");
	}
	return refusals;
}
// ../edsaperia/castle/src/houses.ts
/** In the campaign's order, and then the two of free play. */
var HOUSE_NAMES = [
	"crumb",
	"dangle",
	"drool",
	"honk",
	"scratch",
	"hoot",
	"swank",
	"nod",
	"fleece"
];
// ../edsaperia/castle/src/machines/names.ts
var MACHINE_NAMES = [
	"spit",
	"clock",
	"treadwheel",
	"waterworks",
	"mill",
	"lift",
	"star clock"
];
// ../edsaperia/castle/src/recipe/recipe.ts
/** Whose loot a castle has (src/heist/loot.ts): a castle of the campaign's own, by its id, or things drawn from all of them. */
var HOARDS = [
	"mixed",
	"mousehold",
	"belfry-crag",
	"houndsmoor",
	"goosemere",
	"bearbridge",
	"owlscar",
	"foxhall"
];
/**
* What the house can afford, from poor to rich (#213): what stands and hangs in every room, its cloth and its dyes
* (`src/castle/means.ts`). `any`: the furnishing goes by what a room is for, and by nothing else.
*/
var MEANS = [
	"any",
	"poor",
	"plain",
	"comfortable",
	"fine",
	"rich",
	"richest"
];
/**
* Where a castle keeps whoever is locked up in it: a gaoler's `dungeon`, with cells; or, for one who lives there and has been
* sent to bed without supper, their `own room`, with somebody of the house asleep outside its door (docs/UNDERGROUND.md).
*/
var KEPT_IN = ["dungeon", "own room"];
/** What a strongroom's door may be opened by. Each has a line in `OPENS` in `src/castle/strongroom.ts`. */
var STRONGROOM_OPENERS = [
	"clock",
	"mill",
	"family"
];
/** `any`: nothing is said of them. `on the lake`: out on the water, all but one, until breakfast. `asleep by day`: in a few of its bedchambers, with the curtains drawn, till dusk; a heist then has the best bedchamber in its last round. `asleep until spring`: in their beds, with the castle put up for the winter (docs/ASLEEP.md). `asleep by night`: all of them, in very small beds, and nothing wakes them. `out hunting`: all of them, since breakfast, till the horns come home. */
var HOUSEHOLDS = [
	"any",
	"on the lake",
	"asleep by day",
	"asleep until spring",
	"asleep by night",
	"out hunting"
];
/** Those who can be locked up: the fox comes for them. */
var CAPTIVES = [
	"mouse",
	"bat",
	"dachshund"
];
/** What a recipe that says nothing asks for. A property added later gets the default that keeps old recipes' meaning. */
var DEFAULT_RECIPE = {
	size: 24,
	floors: 4,
	otherDestinationRooms: 4,
	pathsToTopRoom: 3,
	symmetry: "none",
	symmetryDegree: "full",
	curtainWall: "square",
	roomSizes: "usual",
	chapel: "any",
	greatTowers: 0,
	towerRise: 2,
	stairwells: 0,
	descents: 0,
	greatArches: 0,
	scales: 1,
	magic: 0,
	walkways: "none",
	cloisters: 0,
	buttresses: "none",
	floorsBelow: 0,
	siteKind: "valley",
	ground: "any",
	entrance: "plain",
	house: "none",
	criticalRoute: null,
	rounds: 3,
	frees: null,
	watches: 3,
	crossings: 0,
	overlooks: 0,
	ownWays: 0,
	highBridges: 0,
	freesFirst: 0,
	wetCellar: 0,
	shortWalks: 0,
	loot: "chance",
	hoard: "mixed",
	means: "any",
	keptIn: "dungeon",
	climbingTower: "none",
	grandFeature: "none",
	machine: "none",
	household: "any",
	strongroom: "none"
};
/** The most of each that the generator is tested with; not a rule of the game. */
var COUNTS = {
	size: {
		name: "units from its middle to its edge",
		least: 14,
		tooFew: "A castle needs at least 14 units from its middle to its edge, or it has no space for its rooms.",
		most: 32
	},
	rounds: {
		name: "rounds",
		least: 1,
		tooFew: "A heist has at least 1 round.",
		most: 3
	},
	ownWays: {
		name: "ways of their own for each of the crew",
		least: 0,
		tooFew: "Nobody can have fewer than no ways of their own.",
		most: 1
	},
	highBridges: {
		name: "high bridges on Fox’s way",
		least: 0,
		tooFew: "A heist can ask for a high bridge, or not.",
		most: 1
	},
	freesFirst: {
		name: "heists that free their friend first",
		least: 0,
		tooFew: "A heist can free its friend first, or not.",
		most: 1
	},
	wetCellar: {
		name: "cellars that the mill’s water stands in",
		least: 0,
		tooFew: "A castle can’t have fewer than no wet cellars.",
		most: 1
	},
	shortWalks: {
		name: "heists of short walks",
		least: 0,
		tooFew: "A heist can have its walks short, or not.",
		most: 12
	},
	overlooks: {
		name: "rooms where the crew cross that Fox looks down into",
		least: 0,
		tooFew: "Fox can’t look down into fewer than no rooms.",
		most: 1
	},
	crossings: {
		name: "rooms where the crew’s ways cross",
		least: 0,
		tooFew: "A heist can’t have fewer than no rooms where the crew’s ways cross.",
		most: 2
	},
	watches: {
		name: "scenes past the guards",
		least: 0,
		tooFew: "A heist can’t have fewer than no scenes past the guards.",
		most: 3
	},
	floors: {
		name: "floors",
		least: 2,
		tooFew: "A castle needs at least 2 floors, so that the top room is above the entrance.",
		most: 12
	},
	otherDestinationRooms: {
		name: "other destination rooms",
		least: 0,
		tooFew: "A castle cannot have fewer than 0 other destination rooms.",
		most: 24
	},
	pathsToTopRoom: {
		name: "paths to the top room",
		least: 1,
		tooFew: "A castle needs at least 1 path to the top room, or nobody could reach it.",
		most: 8
	},
	greatTowers: {
		name: "great towers",
		least: 0,
		tooFew: "A castle cannot have fewer than 0 great towers.",
		most: 8
	},
	towerRise: {
		name: "storeys that great towers rise",
		least: 1,
		tooFew: "A great tower rises at least 1 storey over the rest of the castle.",
		most: 6
	},
	stairwells: {
		name: "open stairwells",
		least: 0,
		tooFew: "A castle cannot have fewer than 0 open stairwells.",
		most: 4
	},
	descents: {
		name: "times a route goes down",
		least: 0,
		tooFew: "A route cannot go down fewer than 0 times.",
		most: 3
	},
	floorsBelow: {
		name: "floors below ground",
		least: 0,
		tooFew: "A castle cannot have fewer than 0 floors below ground.",
		most: 2
	},
	greatArches: {
		name: "great arches",
		least: 0,
		tooFew: "A castle cannot have fewer than 0 great arches.",
		most: 8
	},
	scales: {
		name: "scales",
		least: 1,
		tooFew: "A castle has its own shape at 1 scale at least.",
		most: 3
	},
	magic: {
		name: "steps of magic",
		least: 0,
		tooFew: "Magic cannot be less than 0.",
		most: 3
	},
	cloisters: {
		name: "cloisters",
		least: 0,
		tooFew: "A castle cannot have fewer than 0 cloisters.",
		most: 3
	}
};
function countRefusal(property, value) {
	const { name, least, tooFew, most } = COUNTS[property];
	if (typeof value !== "number" || !Number.isFinite(value)) return `The number of ${name} must be a whole number.`;
	const asked = `This recipe asks for ${value}.`;
	if (!Number.isInteger(value)) return `The number of ${name} must be a whole number. ${asked}`;
	if (value < least) return `${tooFew} ${asked}`;
	if (value > most) return `The generator makes at most ${most} ${name} for now. ${asked}`;
	return null;
}
/** The values a property may have, for the ones that are chosen from a list. */
var CHOICES$2 = {
	symmetry: {
		name: "symmetry",
		values: SYMMETRIES
	},
	symmetryDegree: {
		name: "degree of symmetry",
		values: [
			"outline",
			"routes",
			"core",
			"nearly",
			"full"
		]
	},
	curtainWall: {
		name: "curtain wall",
		values: [
			"square",
			"octagonal",
			"irregular",
			"concentric"
		]
	},
	roomSizes: {
		name: "room sizes",
		values: [
			"usual",
			"large",
			"grand"
		]
	},
	chapel: {
		name: "chapel",
		values: ["any", "long"]
	},
	loot: {
		name: "loot",
		values: ["chance", "everyRound"]
	},
	hoard: {
		name: "hoard",
		values: HOARDS
	},
	means: {
		name: "means",
		values: MEANS
	},
	keptIn: {
		name: "where whoever is locked up is kept",
		values: KEPT_IN
	},
	grandFeature: {
		name: "grand feature",
		values: [
			"none",
			"great hall",
			"great tower",
			"cloister",
			"stairwell",
			"great kitchen",
			"hall over water"
		]
	},
	machine: {
		name: "machine",
		values: [
			...MACHINE_NAMES,
			"all",
			"none"
		]
	},
	household: {
		name: "household",
		values: HOUSEHOLDS
	},
	strongroom: {
		name: "strongroom",
		values: ["none", ...STRONGROOM_OPENERS]
	},
	climbingTower: {
		name: "climbing tower",
		values: [
			"none",
			"one",
			"low"
		]
	},
	walkways: {
		name: "walkways",
		values: [
			"none",
			"some",
			"many"
		]
	},
	buttresses: {
		name: "buttresses",
		values: [
			"none",
			"some",
			"many"
		]
	},
	siteKind: {
		name: "site kind",
		values: [
			"valley",
			"crag",
			"coast",
			"river",
			"gorge"
		]
	},
	ground: {
		name: "ground",
		values: ["any", "green"]
	},
	entrance: {
		name: "entrance",
		values: [
			"plain",
			"gatehouse",
			"moat",
			"barbican",
			"porch",
			"any"
		]
	},
	house: {
		name: "house",
		values: [...HOUSE_NAMES, "none"]
	}
};
function choiceRefusal(property, value) {
	const { name, values } = CHOICES$2[property];
	if (values.includes(value)) return null;
	const quoted = values.map((one) => `"${one}"`);
	return `The ${name} must be ${quoted.slice(0, -1).join(", ")} or ${quoted.at(-1)}. This recipe asks for "${String(value)}".`;
}
/** The symmetry of the castle's routes: with an outline alone, they have none. */
var routeSymmetry = ({ symmetry, symmetryDegree }) => symmetryDegree === "outline" ? "none" : symmetry;
/** Why each symmetry about the castle's middle can only have some numbers of paths. */
var PATH_RULES = {
	axisMirror: "A mirror across an axis needs an even number of paths, because the grid has no corridor along its axes for a middle one.",
	halfTurn: "A half turn swaps the paths in pairs, so it needs an even number of them.",
	quarterTurn: "A quarter turn moves each path on to the next in fours, so the number of paths must be 4 or 8.",
	twoMirrors: "Two mirrors give each path an image across the castle, so they need an even number of paths.",
	fourMirrors: "Four mirrors repeat each path in fours or eights, so the number of paths must be 4 or 8.",
	eightfold: "An eightfold castle repeats each path in fours, so the number of paths must be 4 or 8."
};
/**
* How many rooms must stand in the castle's very middle, where a room is its own image. A symmetry with a turn repeats
* every other room at least this often: by twos for a half turn or two mirrors, by fours with a quarter turn.
*/
function middleRooms(symmetry, rooms) {
	if (symmetry === "halfTurn" || symmetry === "twoMirrors") return rooms % 2;
	return symmetry === "quarterTurn" || symmetry === "fourMirrors" || symmetry === "eightfold" ? rooms % 4 : 0;
}
/** Why this symmetry can't be had with these numbers. They must each be fine by themselves. */
function symmetryRefusals(recipe) {
	const { pathsToTopRoom: paths, otherDestinationRooms: rooms, floors } = recipe;
	const wall = recipe.symmetry === "eightfold" && recipe.curtainWall !== "octagonal" && recipe.curtainWall !== "concentric" ? [`An eightfold castle needs an eight-sided curtain wall: "octagonal" or "concentric". This recipe asks for "${recipe.curtainWall}".`] : [];
	const symmetry = routeSymmetry(recipe);
	const rule = PATH_RULES[symmetry];
	if (!rule) return wall;
	const refusals = sectorPaths(symmetry, paths) ? wall : [...wall, `${rule} This recipe asks for ${paths}.`];
	const middle = middleRooms(symmetry, rooms);
	if (middle > floors - 2) {
		const group = MOTIONS[symmetry].some(({ aa }) => aa === 0) ? "fours" : "pairs";
		const places = floors - 2;
		refusals.push(`With this symmetry other destination rooms come in ${group}, except one in the middle of each floor between the first and the last. This recipe asks for ${rooms}, which would need ${middle} there, and has ${places === 0 ? "no such floor" : places === 1 ? "1 such floor" : `${places} such floors`}.`);
	}
	return refusals;
}
/** How many of the paths are laid out one by one and could climb by a stairwell: with a symmetry, all their images do too. */
function pathsOffLines(symmetry, paths) {
	if (symmetry === "none") return paths;
	return symmetry === "mirror" ? Math.floor(paths / 2) : sectorPaths(symmetry, paths)?.free ?? 0;
}
/** Why the grand things asked for can't be had together. */
function grandRefusals(recipe) {
	const { floors, stairwells, descents, greatArches, greatTowers, magic, scales, curtainWall, pathsToTopRoom } = recipe;
	const refusals = [];
	if (stairwells > 0 && floors < 3) refusals.push(`An open stairwell climbs at least 3 floors. This recipe has ${floors}.`);
	if (greatArches > 0 && floors < 4) refusals.push(`Great arches carry rooms over at least 2 floors of open space, so a castle needs at least 4 floors for them. This recipe has ${floors}.`);
	const symmetry = routeSymmetry(recipe);
	const able = pathsOffLines(symmetry, pathsToTopRoom) * MOTIONS[symmetry].length;
	if (stairwells > able) refusals.push(able === 0 ? "An open stairwell needs a path that does not run along a mirror line, and this recipe has none." : `Each open stairwell is one path’s way up, and only ${able === 1 ? "1 path" : `${able} paths`} of this recipe can have one. It asks for ${stairwells}.`);
	if (descents > 0 && descents > floors - 3) refusals.push(`A route can go down once from each floor between the second and the top one, so ${descents === 1 ? "going down once" : `going down ${descents} times`} needs at least ${descents + 3} floors. This recipe has ${floors}.`);
	if (descents > 0 && able === 0) refusals.push("A path along a mirror line cannot turn aside to go down, and this recipe has no other.");
	else if (descents > 0 && Math.ceil(stairwells / MOTIONS[symmetry].length) >= able / MOTIONS[symmetry].length) refusals.push("A path that climbs by an open stairwell does not go down again, so at least one path must be left without. This recipe gives a stairwell to all of them.");
	if (scales > 1 && curtainWall !== "octagonal" && curtainWall !== "concentric") refusals.push(`The shape that repeats at several scales has eight sides, so the curtain wall must be "octagonal" or "concentric". This recipe asks for "${curtainWall}".`);
	if (scales === 3 && symmetry !== "none" && symmetry !== "mirror") {
		if (curtainWall === "concentric") refusals.push("Inside two rings there is no space for great towers round a keep in the very middle. A castle with this symmetry can repeat its shape at 3 scales only within one wall, \"octagonal\".");
		else if (symmetry === "fourMirrors") refusals.push("Between four mirrors there is no space for eight-sided great towers, so the shape can repeat at 2 scales at most. This recipe asks for 3.");
	}
	if (magic > 0 && greatArches + stairwells + greatTowers === 0 && scales < 3) refusals.push("Magic holds up what could not stand by itself, so it needs great arches, open stairwells or great towers to work on.");
	return refusals;
}
/** Why a castle like this can't stand across a river or a gorge. */
function channelRefusals(recipe) {
	const { siteKind, floors, curtainWall, grandFeature } = recipe;
	if (siteKind !== "river" && siteKind !== "gorge") return grandFeature === "hall over water" ? [`A hall over water needs a river or a gorge to stand over. This recipe’s site is a ${siteKind}.`] : [];
	const refusals = [];
	const symmetry = routeSymmetry(recipe);
	if (symmetry === "halfTurn" || symmetry === "twoMirrors") {
		if (siteKind === "river") refusals.push("A castle with this symmetry has a hall at ground level from gate to gate, right where the river runs. It can stand over a gorge, or have a symmetric outline only.");
	} else if (symmetry !== "none" && symmetry !== "mirror") refusals.push(`A ${siteKind} runs straight through the castle, which no quarter turn or slanting mirror leaves where it is. With this symmetry, only the outline can be symmetric there.`);
	if (curtainWall === "concentric") refusals.push(`A ${siteKind} would cut the bailey between two rings in half, with no way across, so the curtain wall must be a single one. This recipe asks for "concentric".`);
	if (siteKind === "river" && floors < 3) refusals.push(`A castle crosses a river on its second floor or higher, and has its top room above that, so it needs at least 3 floors. This recipe has ${floors}.`);
	return refusals;
}
/** The least size at which each shape of wall, and each site that water cuts through, still leaves space for a castle. */
var LEAST_SIZE = {
	octagonal: {
		size: 16,
		what: "An eight-sided wall"
	},
	irregular: {
		size: 16,
		what: "A wall along the edge of its site"
	},
	concentric: {
		size: 17,
		what: "A wall in two rings"
	},
	river: {
		size: 19,
		what: "A river"
	},
	gorge: {
		size: 19,
		what: "A gorge"
	}
};
/** Why a castle so small can't have its wall or stand on its site. */
function sizeRefusals({ size, curtainWall, siteKind }) {
	return [curtainWall, siteKind].flatMap((one) => {
		const least = LEAST_SIZE[one];
		return least && size < least.size ? [`${least.what} needs a castle that reaches at least ${least.size} units from its middle. This recipe asks for ${size}.`] : [];
	});
}
/** Fills in a recipe's defaults, or refuses it with every reason it cannot be made. */
function readRecipe(request) {
	const recipe = {
		...DEFAULT_RECIPE,
		...request
	};
	const refusals = [];
	for (const property of Object.keys(COUNTS)) {
		const refusal = countRefusal(property, recipe[property]);
		if (refusal) refusals.push(refusal);
	}
	for (const property of Object.keys(CHOICES$2)) {
		const refusal = choiceRefusal(property, recipe[property]);
		if (refusal) refusals.push(refusal);
	}
	if (refusals.length === 0) refusals.push(...symmetryRefusals(recipe));
	if (refusals.length === 0) refusals.push(...sizeRefusals(recipe), ...grandRefusals(recipe), ...channelRefusals(recipe));
	if (recipe.frees !== null && !CAPTIVES.includes(recipe.frees)) refusals.push(`Whoever is locked up must be "mouse", "bat" or "dachshund", or nobody. This recipe asks for "${String(recipe.frees)}".`);
	refusals.push(...criticalRefusals(recipe.criticalRoute));
	for (const property of Object.keys(request)) if (!(property in DEFAULT_RECIPE)) refusals.push(`A castle recipe has no property called "${property}".`);
	return refusals.length > 0 ? {
		ok: false,
		refusals
	} : {
		ok: true,
		recipe
	};
}
/** Whether a castle is to have a clock, in its great tower if it has one. */
var hasClock = ({ machine }) => machine === "clock" || machine === "all";
// ../edsaperia/castle/src/topology/stairwells.ts
/** Chooses which paths climb by an open stairwell and between which floors: mostly over all of them, or nearly. */
function chooseStairwells(count, paths, floors, rng) {
	const left = paths.slice();
	return Array.from({ length: count }, () => {
		const [path] = left.splice(Math.floor(rng() * left.length), 1);
		const spare = floors - 3;
		const lower = Math.floor(rng() * (Math.min(spare, 2) + 1));
		const upper = Math.floor(rng() * (Math.min(spare - lower, 1) + 1));
		return {
			path,
			from: 1 + lower,
			to: floors - upper
		};
	});
}
/** Whether a floor lies between the ends of a path's stairwell, where the path has space for one place only: a landing. */
var isLanding$1 = (climbs, path, floor) => climbs.some((climb) => climb.path === path && floor > climb.from && floor < climb.to);
/** The most paths that go down from the same floor, but for one path with its images: more leave no space for the rest. */
var MOST_FROM_ONE_FLOOR = 2;
/**
* Chooses which paths go down a floor again, and where: one of them as often as asked, the others up to as often, where
* a floor is not too full of stairs. Never from the top floor, to the ground floor, or where the path climbs by an open
* stairwell. `images` is how many paths of the castle each of these stands for.
*/
function chooseDescents(most, paths, images, floors, climbs, rng) {
	if (most === 0) return [];
	const shuffled = (items) => items.map((item) => ({
		item,
		at: rng()
	})).sort((x, y) => x.at - y.at).map(({ item }) => item);
	const able = shuffled(paths.filter((path) => climbs.every((climb) => climb.path !== path)));
	const count = new Array(floors + 1).fill(0);
	return able.flatMap((path, i) => {
		const times = i === 0 ? most : Math.floor(rng() * (most + 1));
		const from = shuffled(Array.from({ length: floors - 3 }, (_, j) => j + 2)).filter((floor) => i === 0 || count[floor] + images <= MOST_FROM_ONE_FLOOR).slice(0, times);
		for (const floor of from) count[floor] += images;
		return from.map((floor) => ({
			path,
			floor
		}));
	}).sort((x, y) => x.path - y.path || x.floor - y.floor);
}
// ../edsaperia/castle/src/topology/createRoundTopology.ts
/**
* Makes the topology of a castle that is symmetric about its middle: every path starts from a hall in the middle of
* the ground floor and ends in the top room above it.
*
* Only one sector is thought up, and the symmetry's motions repeat it. Its paths run side by side, as in
* `createTopology.ts`, and rooms and links are hung on them the same way, so the same promises hold.
*/
function createRoundTopology(recipe, symmetry, seed) {
	return new RoundTopologyMaker(recipe, symmetry, seed).make();
}
var RoundTopologyMaker = class {
	recipe;
	symmetry;
	rng;
	floors;
	motions;
	entrance;
	topRoom;
	/** The sector's paths side by side, and last the one on the mirror line, if there is one. */
	onPath;
	free;
	onLine;
	/** The motions that keep the mirror line through the gate where it is. */
	lineMotions;
	gaps;
	rooms = [];
	joins = [];
	/** The gaps that already have something across them, as `gap/floor`, and the floors with a room in the middle. */
	bridged = /* @__PURE__ */ new Set();
	middleFloors = /* @__PURE__ */ new Set();
	climbs;
	descents = [];
	constructor(recipe, symmetry, seed) {
		this.recipe = recipe;
		this.symmetry = symmetry;
		this.rng = createRng(seed);
		this.floors = recipe.floors;
		this.motions = MOTIONS[symmetry].map((_, i) => i);
		const { free, onLine } = sectorPaths(symmetry, recipe.pathsToTopRoom);
		[this.free, this.onLine] = [free, onLine];
		this.lineMotions = this.motions.filter((i) => MOTIONS[symmetry][i].aa === 1);
		this.entrance = this.draft("entrance", 1, this.motions);
		this.topRoom = this.draft("topRoom", this.floors, this.motions);
		this.onPath = Array.from({ length: free + (onLine ? 1 : 0) }, () => Array.from({ length: this.floors }, () => []));
		this.climbs = chooseStairwells(Math.ceil(recipe.stairwells / this.motions.length), range$6(free), recipe.floors, this.rng);
		const end = {
			first: 0,
			last: free - 1
		};
		this.gaps = free === 0 ? [] : [...range$6(free - 1).map((path) => ({
			from: path,
			to: path + 1,
			by: 0,
			lowest: 1
		})), ...sectorEdges(symmetry).filter(({ from, by }) => !(onLine && from === "first" && this.lineMotions.includes(by))).map(({ from, to, by }, i) => ({
			from: end[from],
			to: end[to],
			by,
			lowest: i === 0 && isMirror(MOTIONS[symmetry][by]) ? 1 : 2
		}))];
	}
	make() {
		this.addRooms();
		this.addLinks();
		this.fillWithWaypoints();
		for (const { path, floor } of chooseDescents(this.recipe.descents, range$6(this.free), this.motions.length, this.floors, this.climbs, this.rng)) {
			const some = (on) => range$6(1 + this.below(2)).map(() => this.draft("waypoint", on));
			this.descents.push({
				path,
				floor,
				upper: some(floor + 1),
				lower: some(floor)
			});
		}
		return this.write();
	}
	draft(kind, floor, keptBy = [0]) {
		return {
			kind,
			floor,
			keptBy,
			left: false,
			right: false
		};
	}
	below(count) {
		return Math.floor(this.rng() * count);
	}
	pick(choices) {
		return choices[this.below(choices.length)];
	}
	isLine(path) {
		return path === this.free;
	}
	/** Puts a new place somewhere along a path's stretch of one floor. */
	addToPath(kind, path, floor) {
		const stretch = this.onPath[path][floor - 1];
		const place = this.draft(kind, floor, this.isLine(path) ? this.lineMotions : [0]);
		stretch.splice(this.below(stretch.length + 1), 0, place);
		return place;
	}
	/** A junction on a path with nothing on the given side yet: sometimes one already there, otherwise a new one. */
	junctionFreeOn(side, path, floor, not) {
		const free = this.onPath[path][floor - 1].filter((place) => place.kind === "junction" && !place[side] && place !== not);
		const isFull = !this.hasSpace(path, floor, null) && this.onPath[path][floor - 1].length > 0;
		const junction = free.length > 0 && (isFull || this.rng() < .5) ? this.pick(free) : this.addToPath("junction", path, floor);
		junction[side] = true;
		return junction;
	}
	/** Whether something more can stand on a path here, or hang from it on a side. A stairwell's landing is one place. */
	hasSpace(path, floor, side) {
		if (!isLanding$1(this.climbs, path, floor)) return true;
		const on = this.onPath[path][floor - 1];
		return side !== null && (on.length === 0 || on[0].kind === "junction" && !on[0][side]);
	}
	isOpen(gap, floor) {
		const { from, to, by } = this.gaps[gap];
		if (isMirror(MOTIONS[this.symmetry][by])) return this.hasSpace(from, floor, "left") && this.hasSpace(from, floor, "right");
		return from === to ? this.hasSpace(from, floor, null) : this.hasSpace(from, floor, "right") && this.hasSpace(to, floor, "left");
	}
	openGaps(floor) {
		return range$6(this.gaps.length).filter((gap) => this.isOpen(gap, floor) && floor >= this.gaps[gap].lowest && !this.middleFloors.has(floor) && !this.bridged.has(`${gap}/${floor}`));
	}
	/** The two places at the ends of whatever is to cross a gap. Across a mirror line they are images, so one is enough. */
	bridge(gap, floor) {
		this.bridged.add(`${gap}/${floor}`);
		const { from, to, by } = this.gaps[gap];
		const isAcross = isMirror(MOTIONS[this.symmetry][by]);
		const left = this.junctionFreeOn(isAcross && gap === this.gaps.length - 1 && this.gaps.length > this.free ? "left" : "right", from, floor);
		return [left, isAcross ? left : this.junctionFreeOn("left", to, floor, left)];
	}
	/**
	* A floor for something more on a path. The path on the mirror line can't turn aside, so it takes no more on one
	* floor than on another, and nothing on the ground floor, where it is still inside the hall.
	*/
	floorFor(path) {
		if (!this.isLine(path)) return 1 + this.below(this.floors);
		const lengths = this.onPath[path].slice(1).map((stretch) => stretch.length);
		return this.pick(lengths.flatMap((length, i) => length === Math.min(...lengths) ? [i + 2] : []));
	}
	addRooms() {
		const { recipe: { otherDestinationRooms: count }, floors, symmetry } = this;
		const middle = middleRooms(symmetry, count);
		const between = range$6(floors - 2).map((i) => i + 2);
		for (let i = 0; i < middle; i++) this.addMiddleRoom(between.splice(this.below(between.length), 1)[0]);
		const size = this.motions.length;
		const rest = count - middle;
		if (rest % size > 0) this.addLineRoom();
		for (let i = 0; i < Math.floor(rest / size); i++) this.addRoomAnywhere();
	}
	/** A room in the middle of a floor, with a way in from every image of one path. */
	addMiddleRoom(floor) {
		this.middleFloors.add(floor);
		const room = this.addRoom(floor, this.motions);
		const wide = range$6(this.onPath.length).filter((path) => this.hasSpace(path, floor, null));
		const path = wide.length > 0 ? this.pick(wide) : this.below(this.onPath.length);
		const junction = this.addToPath("junction", path, floor);
		junction.left = junction.right = true;
		this.joins.push({
			from: junction,
			to: room,
			by: 0
		});
	}
	addLineRoom() {
		if (this.onLine) {
			this.addToPath("destinationRoom", this.free, this.floorFor(this.free));
			return;
		}
		const across = this.gaps.findIndex(({ by }) => isMirror(MOTIONS[this.symmetry][by]));
		const open = range$6(this.floors).map((i) => i + 1).filter((on) => this.openGaps(on).includes(across));
		this.addJoiningRoom(across, this.pick(open));
	}
	addRoom(floor, keptBy) {
		const room = this.draft("destinationRoom", floor, keptBy);
		this.rooms.push(room);
		return room;
	}
	/** Adds a room off the mirror lines: on a path, beside one, or joining two. */
	addRoomAnywhere() {
		const path = this.below(this.onPath.length);
		const floor = this.floorFor(path);
		const gaps = this.openGaps(floor).filter((gap) => !isMirror(MOTIONS[this.symmetry][this.gaps[gap].by]));
		const ways = [
			() => this.addSideRoom(path, this.hasSpace(path, floor, "left") && this.hasSpace(path, floor, "right") ? floor : 1),
			...this.isLine(path) || !this.hasSpace(path, floor, null) ? [] : [() => this.addToPath("destinationRoom", path, floor)],
			...gaps.length > 0 ? [() => this.addJoiningRoom(this.pick(gaps), floor)] : []
		];
		this.pick(ways)();
	}
	addSideRoom(path, floor) {
		const junction = this.junctionFreeOn(this.pick(["left", "right"]), path, floor);
		if (this.isLine(path)) junction.left = junction.right = true;
		this.joins.push({
			from: junction,
			to: this.addRoom(floor, [0]),
			by: 0
		});
	}
	addJoiningRoom(gap, floor) {
		const { by } = this.gaps[gap];
		const [left, right] = this.bridge(gap, floor);
		const room = this.addRoom(floor, left === right ? [0, by] : [0]);
		this.joins.push({
			from: left,
			to: room,
			by: 0
		});
		if (left !== right) this.joins.push({
			from: room,
			to: right,
			by
		});
	}
	addLinks() {
		for (const floor of range$6(this.floors).map((i) => i + 1)) for (const gap of this.openGaps(floor)) {
			if (this.rng() >= 1 / 3) continue;
			const [from, to] = this.bridge(gap, floor);
			this.joins.push({
				from,
				to,
				by: this.gaps[gap].by
			});
		}
	}
	/** Gives every path a place on every floor. On a floor between the ground and the top it may cross to another stair. */
	fillWithWaypoints() {
		this.onPath.forEach((stretches, path) => stretches.forEach((stretch, i) => {
			if (stretch.length > 0) return;
			this.addToPath("waypoint", path, i + 1);
			if (i > 0 && i < this.floors - 1 && this.hasSpace(path, i + 1, null) && this.rng() < .5) this.addToPath("waypoint", path, i + 1);
		}));
	}
	write() {
		const { motions, symmetry } = this;
		const drafts = [
			this.entrance,
			...range$6(this.floors).flatMap((i) => [
				...this.onPath.flatMap((stretches) => stretches[i]),
				...this.descents.flatMap(({ upper, lower }) => [...upper, ...lower].filter(({ floor }) => floor === i + 1)),
				...this.rooms.filter(({ floor }) => floor === i + 1)
			]),
			this.topRoom
		];
		/** A place's images are the same wherever a motion that keeps it comes first, so each is known by the lowest motion to it. */
		const imageOf = (place, by) => Math.min(...place.keptBy.map((kept) => inTurn(symmetry, kept, by)));
		const counts = {
			destinationRoom: 0,
			junction: 0,
			waypoint: 0
		};
		const words = {
			destinationRoom: "room",
			junction: "junction",
			waypoint: "waypoint"
		};
		const ids = new Map(drafts.map((place) => [place, new Map(motions.filter((by) => imageOf(place, by) === by).map((by) => {
			const { kind } = place;
			return [by, kind === "entrance" ? "entrance" : kind === "topRoom" ? "top-room" : `${words[kind]}-${++counts[kind]}`];
		}))]));
		const id = (place, by) => ids.get(place).get(imageOf(place, by));
		const stepsOf = this.onPath.map((stretches, path) => [
			this.entrance,
			...stretches.flatMap((stretch, i) => [...stretch, ...this.descents.filter((one) => one.path === path && one.floor === i + 1).flatMap(({ upper, lower }) => [...upper, ...lower])]),
			this.topRoom
		]);
		const steps = stepsOf.flatMap((path) => path.slice(1).map((to, i) => ({
			from: path[i],
			to,
			by: 0
		})));
		const connections = [];
		const seen = /* @__PURE__ */ new Set();
		for (const motion of motions) for (const { from, to, by } of [...steps, ...this.joins]) {
			const [one, other] = [id(from, motion), id(to, inTurn(symmetry, by, motion))];
			if (seen.has(`${one} ${other}`)) continue;
			seen.add(`${one} ${other}`).add(`${other} ${one}`);
			const isDown = from.floor > to.floor;
			connections.push({
				from: isDown ? other : one,
				to: isDown ? one : other,
				kind: from.floor === to.floor ? "level" : "climb"
			});
		}
		return {
			floors: this.floors,
			places: drafts.flatMap((place) => [...ids.get(place).values()].map((name) => ({
				id: name,
				kind: place.kind,
				floor: place.floor
			}))).sort((one, other) => one.floor - other.floor),
			connections,
			paths: motions.flatMap((motion) => stepsOf.filter((path) => imageOf(path[1], motion) === motion).map((path) => path.map((place) => id(place, motion)))),
			...this.climbs.length > 0 ? { stairwells: this.climbs } : {},
			...this.descents.length > 0 ? { descents: this.descents.map(({ path, floor, upper, lower }) => ({
				path,
				floor,
				upper: upper.map((place) => id(place, 0)),
				lower: lower.map((place) => id(place, 0))
			})) } : {},
			mirror: null,
			round: {
				images: motions.map((motion) => Object.fromEntries(drafts.flatMap((place) => [...ids.get(place)].map(([by, name]) => [name, id(place, inTurn(symmetry, by, motion))])))),
				sector: drafts.map((place) => id(place, 0))
			}
		};
	}
};
var range$6 = (count) => Array.from({ length: Math.max(count, 0) }, (_, i) => i);
// ../edsaperia/castle/src/topology/createTopology.ts
var opposite = {
	left: "right",
	right: "left"
};
/**
* Makes the topology a recipe asks for. The same recipe and seed always give the same one.
*
* The paths run side by side, each with places of its own on every floor. Rooms and links are then hung on
* them, and nothing hung on a path ever joins the entrance or the top room. So the top room has exactly one
* way in per path, and there can never be more separate paths than were asked for.
*
* With mirror symmetry the first path is the mirror image of the last, and so on inwards. Whatever is done
* to one path is done to its mirror image in the same step. The symmetries about the castle's middle are made in
* `createRoundTopology.ts`.
*/
function createTopology(request, seed) {
	const reading = readRecipe(request);
	if (!reading.ok) throw new Error(reading.refusals.join(" "));
	const symmetry = routeSymmetry(reading.recipe);
	if (symmetry !== "none" && symmetry !== "mirror") return createRoundTopology(reading.recipe, symmetry, seed);
	return new TopologyMaker(reading.recipe, seed).make();
}
var TopologyMaker = class {
	recipe;
	rng;
	mirrored;
	pathCount;
	entrance;
	topRoom;
	/** The places on each path, floor by floor in walking order: `onPath[path][floor - 1]`. */
	onPath;
	/** The gaps between neighbouring paths that already have something across them, as `gapKey` names them. */
	bridged = /* @__PURE__ */ new Set();
	climbs;
	/** Where paths go down and up again, with the waypoints they pass. */
	descents = [];
	/** The paths that the crew of a critical route have. */
	crew = /* @__PURE__ */ new Map();
	/** The crossings whose two paths are neighbours. */
	crossings = [];
	constructor(recipe, seed) {
		this.recipe = recipe;
		this.rng = createRng(seed);
		this.mirrored = routeSymmetry(recipe) === "mirror";
		this.pathCount = recipe.pathsToTopRoom;
		this.entrance = draft("entrance", 1);
		this.topRoom = draft("topRoom", recipe.floors);
		this.onPath = Array.from({ length: this.pathCount }, () => Array.from({ length: recipe.floors }, () => []));
		const free = this.mirrored ? Math.floor(this.pathCount / 2) : this.pathCount;
		let open = range$5(free);
		if (recipe.criticalRoute) {
			const crew = crewPaths(recipe.criticalRoute, recipe.floors).slice(0, free);
			const deals = range$5(8).map(() => open.map((path) => [this.rng(), path]).sort((x, y) => x[0] - y[0]).map(([, path]) => path));
			const goodOf = (paths) => crew.filter(({ loops }, i) => loops.length > 0 && [paths[i] - 1, paths[i] + 1].some((path) => paths.indexOf(path) >= crew.length)).length;
			const wished = this.mirrored ? [] : crossingsOf(recipe.criticalRoute, recipe.floors);
			const pathOf = (paths, who) => paths[crew.findIndex((own) => own.who === who)];
			const isNear = (paths, { who, through }) => Math.abs(pathOf(paths, who) - pathOf(paths, through)) === 1;
			const good = (paths) => 10 * wished.filter((one) => isNear(paths, one)).length + goodOf(paths);
			const paths = (wished.length ? [...deals, ...orders$1(open)] : deals).reduce((best, one) => good(one) > good(best) ? one : best);
			crew.forEach((own, i) => this.crew.set(paths[i], own));
			for (const one of wished) {
				const key = gapKey(Math.min(pathOf(paths, one.who), pathOf(paths, one.through)), one.floor);
				if (!isNear(paths, one) || this.bridged.has(key)) continue;
				this.bridged.add(key);
				this.crossings.push(one);
			}
			open = open.filter((path) => !this.crew.has(path));
		}
		const own = this.climbOfCrew();
		this.climbs = own ? [own] : [];
		this.climbs.push(...chooseStairwells(Math.min(open.length, Math.ceil(recipe.stairwells / (this.mirrored ? 2 : 1))), open, recipe.floors, this.rng));
	}
	/**
	* The open stairwell that is the castle's grand feature: on the path of whoever is to come through it, between two of
	* their stops. On the floors between, which have space for a landing only, they have no other stop.
	*/
	climbOfCrew() {
		const { criticalRoute, floors } = this.recipe;
		const use = criticalRoute?.places?.find(({ is }) => is === "stairwell")?.by[0];
		const [path] = [...this.crew].find(([, { who }]) => who === use?.who) ?? [];
		if (!criticalRoute || !use || !("from" in use) || path === void 0) return void 0;
		const own = criticalRoute.stops.filter(({ who }) => who === use.who);
		const at = floorsFor(own, criticalRoute.ways, floors);
		const [low, high] = [use.from, use.to].map((id) => at[own.findIndex((stop) => stop.id === id)]).sort((a, b) => a - b);
		const ends = [
			low,
			...this.crew.get(path).stops.map(({ floor }) => floor).filter((floor) => floor > low && floor < high),
			high
		].sort((a, b) => a - b);
		const [from, to] = ends.slice(1).map((end, i) => [ends[i], end]).sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
		return to - from >= 2 ? {
			path,
			from,
			to
		} : void 0;
	}
	make() {
		this.addStops();
		this.addRooms();
		this.addLinks();
		this.fillWithWaypoints();
		this.addDescents();
		return this.write();
	}
	/**
	* Where the ways that wish for a high bridge are to have it: on the corridors of their path between the two stops.
	* Not on the ground. A stop that is found later, once the castle is done, is taken to be near the next.
	*/
	overAir(paths) {
		const { criticalRoute, floors } = this.recipe;
		if (!criticalRoute?.ways.some(({ hasBridge }) => hasBridge)) return {};
		const all = [...this.crew].flatMap(([path, { who }]) => {
			const places = paths[path];
			const own = criticalRoute.stops.filter((stop) => stop.who === who);
			const at = floorsFor(own, criticalRoute.ways, floors);
			/** The first place and the last that a stop can be at. */
			const spanOf = (id) => {
				const i = own.findIndex((stop) => stop.id === id);
				const known = places.findIndex((place) => own[i].purpose === "gate hall" ? place.isStart : own[i].purpose === "crown room" ? place.isEnd : place.stop?.id === id || place.stop?.also === id);
				if (known >= 0) return [known, known];
				const on = places.flatMap(({ floor }, k) => floor === at[i] ? [k] : []);
				return [on[0] ?? 0, on.at(-1) ?? 0];
			};
			const wished = /* @__PURE__ */ new Set();
			const ways = own.slice(1).flatMap((stop, i) => criticalRoute.ways.filter(({ from, to }) => from === own[i].id && to === stop.id).filter(({ hasBridge }) => hasBridge));
			for (const { from, to } of ways) {
				const [[a, b], [c, d]] = [spanOf(from), spanOf(to)];
				const [least, most] = b <= c ? [b, c] : d <= a ? [d, a] : [0, 0];
				for (let k = least; k < most; k++) if (Math.max(places[k].floor, places[k + 1].floor) > 1) wished.add(k);
			}
			return wished.size ? [{
				path,
				places: [...wished].map((k) => places[k + 1].id)
			}] : [];
		});
		return all.length ? { overAir: all } : {};
	}
	/** Each has a waypoint or two on the floor above and again on its own floor, and so has its mirror image. */
	addDescents() {
		const free = range$5(this.mirrored ? Math.floor(this.pathCount / 2) : this.pathCount).filter((path) => !this.crew.has(path));
		if (free.length === 0) return;
		for (const { path, floor } of chooseDescents(this.recipe.descents, free, this.mirrored ? 2 : 1, this.recipe.floors, this.climbs, this.rng)) {
			const some = (on) => range$5(1 + this.below(2)).map(() => draft("waypoint", on));
			const [upper, lower] = [some(floor + 1), some(floor)];
			this.descents.push({
				path,
				floor,
				upper,
				lower
			});
			if (this.mirrored) this.descents.push({
				path: this.twinPath(path),
				floor,
				upper: upper.map(pairWithNew),
				lower: lower.map(pairWithNew)
			});
		}
	}
	/** Puts each of the crew's stops on their path, or beside it, and joins the path to the next one before and after a second way. */
	addStops() {
		const features = new Map((this.recipe.criticalRoute?.places ?? []).filter(({ is }) => is !== "crossing").flatMap(({ is, by }) => by.flatMap((use) => "at" in use ? [[use.at, is]] : [])));
		const pathOf = new Map([...this.crew].map(([path, { who }]) => [who, path]));
		/** Both sides of each crossing, to be joined once both are there: the room, and a place on the path beside it. */
		const [rooms, doors] = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Map()];
		for (const [path, { who, stops, loops }] of this.crew) {
			const standsAt = /* @__PURE__ */ new Map();
			const cross = (before) => {
				for (const one of this.crossings) {
					if (one.through !== who || one.before !== before || one.shared) continue;
					const room = this.putOnPath("destinationRoom", path, one.floor, this.onPath[path][one.floor - 1].length);
					const { squares } = one.place.least ?? {};
					const { aside } = one.place.wants ?? {};
					room.stop = {
						id: one.stop.id,
						purpose: one.stop.purpose,
						...squares ? { squares } : {},
						...aside ? { aside } : {},
						...one.seenFrom ? { isSeenFromAbove: true } : {}
					};
					rooms.set(one, room);
				}
			};
			for (const { stop, floor } of stops) {
				cross(stop.id);
				const crossing = this.crossings.find((one) => one.stop.id === stop.id);
				if (crossing) {
					const door = this.putOnPath("junction", path, floor, this.onPath[path][floor - 1].length);
					door.isKept = true;
					doors.set(crossing, door);
					standsAt.set(stop.id, door);
					continue;
				}
				const isBeside = BESIDE_THE_WAY.has(stop.purpose);
				const place = this.putOnPath(isBeside ? "junction" : "destinationRoom", path, floor, this.onPath[path][floor - 1].length);
				standsAt.set(stop.id, place);
				const looksDown = this.crossings.find((one) => one.seenFrom === stop.id);
				const own = {
					id: stop.id,
					purpose: stop.purpose,
					...stop.wayIn === "from above" ? { isFromAbove: true } : {},
					...features.has(stop.id) ? { is: features.get(stop.id) } : {},
					...looksDown ? { looksDownOn: looksDown.stop.id } : {}
				};
				if (!isBeside) {
					const shared = this.crossings.find((one) => one.shared === stop.id);
					const { squares } = shared?.place.least ?? {};
					const { aside } = shared?.place.wants ?? {};
					place.stop = shared ? {
						...own,
						...squares ? { squares } : {},
						...aside ? { aside } : {},
						also: shared.stop.id,
						...shared.seenFrom ? { isSeenFromAbove: true } : {}
					} : own;
					if (shared) rooms.set(shared, place);
					continue;
				}
				const room = draft("destinationRoom", floor);
				room.stop = own;
				place.isKept = true;
				const side = this.pick(["left", "right"]);
				place[side] = room;
				if (this.mirrored) {
					place.twin.isKept = true;
					place.twin[opposite[side]] = pairWithNew(room);
				}
			}
			cross(null);
			for (const { before, after } of loops) this.addLoop(path, before === null ? null : standsAt.get(before), after === null ? null : standsAt.get(after));
		}
		for (const [one, room] of rooms) {
			const [own, other] = [pathOf.get(one.who), pathOf.get(one.through)];
			const side = other > own ? "right" : "left";
			const door = doors.get(one);
			door[side] = room;
			room[opposite[side]] = door;
		}
	}
	/**
	* A way round from one stop to another: over to a path beside this one before the first, up that one, and back after the
	* second. All paths start in the gate hall and end in the top room, so from the one or to the other there is one link less.
	*/
	addLoop(path, before, after) {
		const { floors } = this.recipe;
		const low = before?.floor ?? 0;
		const high = after ? Math.max(after.floor, Math.min(floors, low + 1)) : floors + 1;
		const links = [low, high].filter((floor) => floor >= 1 && floor <= floors);
		const others = [path - 1, path + 1].filter((other) => other >= 0 && other < this.pathCount && !this.isMiddleGap(Math.min(path, other)) && links.every((floor) => !this.bridged.has(gapKey(Math.min(path, other), floor)) && this.hasSpace(other, floor, other < path ? "right" : "left")));
		if (others.length === 0 || low === high) return;
		const other = this.pick(others);
		const [gap, side] = [Math.min(path, other), other < path ? "left" : "right"];
		for (const floor of links) {
			this.bridged.add(gapKey(gap, floor)).add(gapKey(this.twinGap(gap), floor));
			const stretch = this.onPath[path][floor - 1];
			const at = floor === low ? stretch.indexOf(before) : after.floor === high ? stretch.indexOf(after) + 1 : 0;
			const own = this.putOnPath("junction", path, floor, at);
			const beyond = this.junctionFreeOn(opposite[side], other, floor);
			own[side] = beyond;
			beyond[opposite[side]] = own;
			if (this.mirrored) {
				own.twin[opposite[side]] = beyond.twin;
				beyond.twin[side] = own.twin;
			}
		}
	}
	/**
	* Where on a path's stretch of one floor something more can go, of all its places from 0 to the last: anywhere, but for
	* the part of a path that one of the crew walks, which is kept short.
	*/
	openPositions(path, floor) {
		const all = range$5(this.onPath[path][floor - 1].length + 1);
		const crew = this.crew.get(this.mirrored ? Math.min(path, this.twinPath(path)) : path);
		if (!crew || floor < crew.from || floor > crew.to) return all;
		const on = this.onPath[path][floor - 1].map((place, i) => ({
			place,
			i
		})).filter(({ place }) => place.stop || place.isKept);
		const [first, last] = [on[0]?.i ?? 0, (on.at(-1)?.i ?? -1) + 1];
		return all.filter((at) => floor === crew.from && !crew.startsAtGate && at <= first || floor === crew.to && !crew.endsAtCrown && at >= last);
	}
	below(count) {
		return Math.floor(this.rng() * count);
	}
	pick(choices) {
		return choices[this.below(choices.length)];
	}
	anyFloor() {
		return 1 + this.below(this.recipe.floors);
	}
	twinPath(path) {
		return this.mirrored ? this.pathCount - 1 - path : path;
	}
	twinGap(gap) {
		return this.mirrored ? this.pathCount - 2 - gap : gap;
	}
	onMirrorLine(path) {
		return this.mirrored && this.twinPath(path) === path;
	}
	isMiddleGap(gap) {
		return this.mirrored && this.twinGap(gap) === gap;
	}
	/** Whether something more can stand on a path here, or hang from it on a side. A stairwell's landing is one place. */
	hasSpace(path, floor, side) {
		if (this.crew.size > 0 && this.openPositions(path, floor).length === 0) return false;
		const own = this.mirrored && this.twinPath(path) < path ? this.twinPath(path) : path;
		if (!isLanding$1(this.climbs, own, floor)) return true;
		const on = this.onPath[path][floor - 1];
		return side !== null && (on.length === 0 || on[0].kind === "junction" && on[0][side] === null);
	}
	openGaps(floor) {
		return range$5(this.pathCount - 1).filter((gap) => !this.bridged.has(gapKey(gap, floor)) && this.hasSpace(gap, floor, "right") && this.hasSpace(gap + 1, floor, "left"));
	}
	addRooms() {
		const { otherDestinationRooms, floors } = this.recipe;
		const stops = [...this.crew.values()].reduce((sum, own) => sum + own.stops.length, 0) * (this.mirrored ? 2 : 1);
		const rooms = Math.max(0, otherDestinationRooms - stops);
		if (!this.mirrored) {
			for (let i = 0; i < rooms; i++) this.addRoomAnywhere();
			return;
		}
		const middlePath = this.pathCount % 2 === 1;
		const space = middlePath ? rooms : floors;
		let onTheLine = rooms % 2;
		for (let pair = 0; pair < Math.floor(rooms / 2); pair++) if (onTheLine + 2 <= space && this.rng() < .25) onTheLine += 2;
		for (let i = 0; i < onTheLine; i++) {
			const middle = Math.floor((this.pathCount - 1) / 2);
			if (middlePath) this.addToPath("destinationRoom", middle, this.anyFloor());
			else {
				const open = range$5(floors).map((below) => below + 1).filter((floor) => this.openGaps(floor).includes(middle));
				if (open.length > 0) this.addJoiningRoom(middle, this.pick(open));
			}
		}
		for (let i = onTheLine; i < rooms; i += 2) this.addRoomAnywhere();
	}
	/** Adds a room off the mirror line, and its mirror image with it: on a path, beside one, or joining two. */
	addRoomAnywhere() {
		const floor = this.anyFloor();
		const paths = range$5(this.pathCount).filter((path) => !this.onMirrorLine(path) && this.hasSpace(path, floor, null));
		const gaps = this.openGaps(floor).filter((gap) => !this.isMiddleGap(gap));
		const ways = [
			() => {
				let [path, side] = [this.below(this.pathCount), this.pick(["left", "right"])];
				if (this.crew.size > 0 && !this.hasSpace(path, floor, side)) {
					const open = range$5(this.pathCount).flatMap((one) => ["left", "right"].filter((on) => this.hasSpace(one, floor, on)).map((on) => [one, on]));
					if (open.length > 0) [path, side] = this.pick(open);
				}
				this.addSideRoom(path, this.hasSpace(path, floor, side) ? floor : 1, side);
			},
			...paths.length > 0 ? [() => this.addToPath("destinationRoom", this.pick(paths), floor)] : [],
			...gaps.length > 0 ? [() => this.addJoiningRoom(this.pick(gaps), floor)] : []
		];
		this.pick(ways)();
	}
	/** Puts a new place somewhere along a path's stretch of one floor, and its mirror image along the twin path. */
	addToPath(kind, path, floor) {
		const open = this.crew.size > 0 ? this.openPositions(path, floor) : [];
		return this.putOnPath(kind, path, floor, open.length > 0 ? this.pick(open) : this.below(this.onPath[path][floor - 1].length + 1));
	}
	putOnPath(kind, path, floor, position) {
		const stretch = this.onPath[path][floor - 1];
		const place = draft(kind, floor);
		stretch.splice(position, 0, place);
		const twinPath = this.twinPath(path);
		if (twinPath !== path) {
			const twin = pairWithNew(place);
			this.onPath[twinPath][floor - 1].splice(position, 0, twin);
		}
		return place;
	}
	/** A junction on a path with nothing on the given side yet: sometimes one already there, otherwise a new one. */
	junctionFreeOn(side, path, floor) {
		const free = this.onPath[path][floor - 1].filter((place) => place.kind === "junction" && place[side] === null && !place.isKept);
		const isFull = !this.hasSpace(path, floor, null) && this.onPath[path][floor - 1].length > 0;
		return free.length > 0 && (isFull || this.rng() < .5) ? this.pick(free) : this.addToPath("junction", path, floor);
	}
	addSideRoom(path, floor, side) {
		const junction = this.junctionFreeOn(side, path, floor);
		const room = draft("destinationRoom", floor);
		junction[side] = room;
		if (this.mirrored) junction.twin[opposite[side]] = pairWithNew(room);
	}
	/** A room between two neighbouring paths, with a way in from each. */
	addJoiningRoom(gap, floor) {
		const [left, right] = this.bridge(gap, floor);
		const room = draft("destinationRoom", floor);
		left.right = room;
		right.left = room;
		if (this.mirrored && !this.isMiddleGap(gap)) {
			const twin = pairWithNew(room);
			left.twin.left = twin;
			right.twin.right = twin;
		}
	}
	addLinks() {
		for (const floor of range$5(this.recipe.floors).map((i) => i + 1)) for (const gap of range$5(this.pathCount - 1)) {
			if (this.twinGap(gap) < gap || !this.openGaps(floor).includes(gap) || this.rng() >= 1 / 3) continue;
			const [left, right] = this.bridge(gap, floor);
			left.right = right;
			right.left = left;
			if (this.mirrored) {
				left.twin.left = right.twin;
				right.twin.right = left.twin;
			}
		}
	}
	/**
	* The two junctions, one on each side of a gap, for something to go across it. A gap is crossed at most once
	* on each floor, so what crosses it never has to cross another connection on that floor.
	*/
	bridge(gap, floor) {
		this.bridged.add(gapKey(gap, floor)).add(gapKey(this.twinGap(gap), floor));
		const left = this.junctionFreeOn("right", gap, floor);
		return [left, this.isMiddleGap(gap) ? left.twin : this.junctionFreeOn("left", gap + 1, floor)];
	}
	/** Gives every path a place on every floor. On a floor between the ground and the top it may cross to another stair. */
	fillWithWaypoints() {
		for (const path of range$5(this.pathCount)) {
			if (this.twinPath(path) < path) continue;
			for (const [i, stretch] of this.onPath[path].entries()) {
				if (stretch.length > 0) continue;
				const between = i > 0 && i < this.recipe.floors - 1;
				this.addToPath("waypoint", path, i + 1);
				if (between && this.hasSpace(path, i + 1, null) && this.rng() < .5) this.addToPath("waypoint", path, i + 1);
			}
		}
	}
	write() {
		const drafts = /* @__PURE__ */ new Set([this.entrance]);
		for (const i of range$5(this.recipe.floors)) {
			for (const place of this.onPath.flatMap((stretches) => stretches[i])) {
				if (place.left?.kind === "destinationRoom") drafts.add(place.left);
				drafts.add(place);
				if (place.right?.kind === "destinationRoom") drafts.add(place.right);
			}
			for (const { upper, lower } of this.descents) for (const place of [...upper, ...lower]) if (place.floor === i + 1) drafts.add(place);
		}
		drafts.add(this.topRoom);
		const ids = /* @__PURE__ */ new Map();
		const counts = {
			destinationRoom: 0,
			junction: 0,
			waypoint: 0
		};
		const words = {
			destinationRoom: "room",
			junction: "junction",
			waypoint: "waypoint"
		};
		for (const place of drafts) if (place.kind === "entrance") ids.set(place, "entrance");
		else if (place.kind === "topRoom") ids.set(place, "top-room");
		else ids.set(place, `${words[place.kind]}-${++counts[place.kind]}`);
		const id = (place) => ids.get(place);
		const connections = [];
		const connect = (from, to) => connections.push({
			from: id(from.floor > to.floor ? to : from),
			to: id(from.floor > to.floor ? from : to),
			kind: from.floor === to.floor ? "level" : "climb"
		});
		const paths = this.onPath.map((stretches, path) => [
			this.entrance,
			...stretches.flatMap((stretch, i) => [...stretch, ...this.descents.filter((one) => one.path === path && one.floor === i + 1).flatMap(({ upper, lower }) => [...upper, ...lower])]),
			this.topRoom
		]);
		for (const path of paths) path.slice(1).forEach((place, i) => connect(path[i], place));
		const onPaths = new Set(paths.flat());
		for (const place of paths.flatMap((path) => path.slice(1, -1))) {
			if (place.left?.kind === "destinationRoom" && !onPaths.has(place.left)) connect(place.left, place);
			if (place.right) connect(place, place.right);
		}
		return {
			floors: this.recipe.floors,
			places: [...drafts].map((place) => ({
				id: id(place),
				kind: place.kind,
				floor: place.floor,
				...place.stop ? { stop: place.stop } : {}
			})),
			connections,
			paths: paths.map((path) => path.map(id)),
			...this.crew.size > 0 ? { crew: [...this.crew].map(([path, { who, from, to, isOverWall }]) => ({
				who,
				path,
				from,
				to,
				...isOverWall ? { isOverWall } : {}
			})) } : {},
			...this.climbs.length > 0 ? { stairwells: this.climbs } : {},
			...this.descents.length > 0 ? { descents: this.descents.filter(({ path }) => !this.mirrored || path < this.twinPath(path)).map(({ path, floor, upper, lower }) => ({
				path,
				floor,
				upper: upper.map(id),
				lower: lower.map(id)
			})) } : {},
			...this.overAir(paths.map((path) => path.map((place) => ({
				id: id(place),
				floor: place.floor,
				stop: place.stop,
				isStart: place.kind === "entrance",
				isEnd: place.kind === "topRoom"
			})))),
			mirror: this.mirrored ? Object.fromEntries([...drafts].map((place) => [id(place), id(place.twin)])) : null
		};
	}
};
function draft(kind, floor) {
	const place = {
		kind,
		floor,
		left: null,
		right: null
	};
	place.twin = place;
	return place;
}
/** Makes a place's mirror image, a place of its own. */
function pairWithNew(place) {
	const twin = draft(place.kind, place.floor);
	twin.twin = place;
	place.twin = twin;
	return twin;
}
/** Every order of a few things; of more than five, none, for there are too many. */
function orders$1(items) {
	if (items.length > 5) return [];
	return items.length === 0 ? [[]] : items.flatMap((one) => orders$1(items.filter((other) => other !== one)).map((rest) => [one, ...rest]));
}
var range$5 = (count) => Array.from({ length: Math.max(count, 0) }, (_, i) => i);
var gapKey = (gap, floor) => `${gap}/${floor}`;
// ../edsaperia/castle/src/topology/topology.ts
/** A place with its image in each mirror and turn of the castle, itself among them. */
var imagesOfPlace = ({ mirror, round }, id) => [.../* @__PURE__ */ new Set([
	id,
	...mirror ? [mirror[id]] : [],
	...round?.images.map((image) => image[id]) ?? []
])];
/** The places that are to look down into another one, each with that one. */
var overlooks = ({ places }) => places.flatMap(({ id, stop }) => {
	const over = stop?.looksDownOn === void 0 ? void 0 : places.find((one) => one.stop && (one.stop.id === stop.looksDownOn || one.stop.also === stop.looksDownOn));
	return over ? [{
		from: id,
		over: over.id
	}] : [];
});
// ../edsaperia/castle/src/architecture/plan.ts
var along = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
var distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** The unit direction from a to b. */
function direction(a, b) {
	const size = distance(a, b);
	return [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
}
/** Whether edge i of an outline faces the unit direction `out`, to within a few degrees. */
function facesTowards(outline, i, out) {
	const [x, y] = direction(outline[i], outline[(i + 1) % outline.length]);
	return y * out[0] - x * out[1] > .99;
}
/** A quarter turn anticlockwise. For the direction of an outline's edge, it points into the cell. */
var leftOf$1 = ([x, y]) => [-y, x];
/** The edges of an anticlockwise outline; edge i starts at corner i. */
function edgesOf(outline) {
	return outline.map((from, i) => {
		const to = outline[(i + 1) % outline.length];
		return {
			from,
			to,
			length: distance(from, to)
		};
	});
}
/** The outline with each edge moved inwards by its own amount. Edges in line with each other need the same amount. */
function insetOutline(outline, amount) {
	const amounts = typeof amount === "number" ? outline.map(() => amount) : amount;
	const n = outline.length;
	return outline.map((corner, i) => {
		const before = direction(outline[(i + n - 1) % n], corner);
		const after = direction(corner, outline[(i + 1) % n]);
		const cross = before[0] * after[1] - before[1] * after[0];
		if (Math.abs(cross) < 1e-9) {
			const inward = leftOf$1(after);
			return [corner[0] + inward[0] * amounts[i], corner[1] + inward[1] * amounts[i]];
		}
		const p = -amounts[i] / cross;
		const q = amounts[(i + n - 1) % n] / cross;
		return [corner[0] + p * before[0] + q * after[0], corner[1] + p * before[1] + q * after[1]];
	});
}
/**
* The sides of a cell among others. Rooms can join several cells, so walls follow from this: a side whose neighbour is
* in the same room is open, and any other side is the room's perimeter.
*/
function sidesOf(cell, cells) {
	const EPS = 1e-9;
	const others = cells.filter((other) => other.id !== cell.id);
	const outline = [];
	const neighbours = [];
	for (const { from, to, length } of edgesOf(cell.outline)) {
		const d = direction(from, to);
		/** How far along this edge's line a point is, or undefined if it is off the line. */
		const onLine = ([x, y]) => Math.abs((x - from[0]) * d[1] - (y - from[1]) * d[0]) < EPS ? (x - from[0]) * d[0] + (y - from[1]) * d[1] : void 0;
		const shared = others.flatMap((other) => edgesOf(other.outline).flatMap((edge) => {
			const [end, start] = [onLine(edge.from), onLine(edge.to)];
			return start !== void 0 && end !== void 0 && Math.min(end, length) - Math.max(start, 0) > EPS ? [{
				id: other.id,
				start,
				end
			}] : [];
		}));
		const stops = [
			0,
			length,
			...shared.flatMap(({ start, end }) => [start, end]).filter((s) => s > EPS && s < length - EPS)
		].sort((a, b) => a - b).filter((s, i, all) => i === 0 || s - all[i - 1] > EPS);
		for (let i = 1; i < stops.length; i++) {
			const middle = (stops[i - 1] + stops[i]) / 2;
			outline.push(along(from, to, stops[i - 1] / length));
			neighbours.push(shared.find(({ start, end }) => start < middle && middle < end)?.id);
		}
	}
	return {
		outline,
		neighbours
	};
}
// ../edsaperia/castle/src/architecture/planCells.ts
/** The cells of a plan, kept while the plan is: a castle's storeys are read several times as it is made. */
var madeCells = /* @__PURE__ */ new WeakMap();
var keptSides = /* @__PURE__ */ new Map();
/** All that the sides of a cell depend on: where it is, and how the squares round it are cut. */
function keyOf(cuts, { id, u, v }) {
	let key = id;
	for (let a = u - 3; a < u + 3; a++) for (let b = v - 3; b < v + 3; b++) key += cutAt(cuts, a, b)?.[1] ?? "-";
	return key;
}
function planCellsOf(cuts) {
	const before = madeCells.get(cuts);
	if (before) return before;
	const cells = completeCells(cuts);
	const byCorner = new Map(cells.map((cell) => [`${cell.u},${cell.v}`, cell]));
	const made = new Map(cells.map((cell) => {
		const key = keyOf(cuts, cell);
		const kept = keptSides.get(key);
		if (kept) return [cell.id, {
			id: cell.id,
			cell,
			centre: [cell.u * H, cell.v * H],
			sides: kept
		}];
		const { outline, neighbours } = sidesOf(cell, [
			-2,
			-1,
			0,
			1,
			2
		].flatMap((du) => [
			-2,
			-1,
			0,
			1,
			2
		].flatMap((dv) => byCorner.get(`${cell.u + du},${cell.v + dv}`) ?? [])));
		const sides = outline.map((from, i) => {
			const to = outline[(i + 1) % outline.length];
			return {
				from,
				to,
				length: distance(from, to),
				beyond: neighbours[i]
			};
		});
		if (keptSides.size > 4e4) keptSides.clear();
		keptSides.set(key, sides);
		return [cell.id, {
			id: cell.id,
			cell,
			centre: [cell.u * H, cell.v * H],
			sides
		}];
	}));
	madeCells.set(cuts, made);
	return made;
}
/** The cell over a place in plan, if the grid reaches that far. */
function cellAt(cuts, cells, x, y) {
	const [u, v] = [Math.floor(x / H), Math.floor(y / H)];
	const cut = cutAt(cuts, u, v);
	if (!cut) return void 0;
	const corners = (u - v) % 2 === 0 ? [[u, v], [u + 1, v + 1]] : [[u + 1, v], [u, v + 1]];
	const [main, gap] = corners[0][0] % 2 === 0 ? corners : [corners[1], corners[0]];
	const reach = {
		even: H,
		octagon: H + .5,
		offset: Math.SQRT1_2
	}[cut];
	const id = Math.abs(x - main[0] * H) + Math.abs(y - main[1] * H) <= reach ? `main:${main[0]},${main[1]}` : `gap:${gap[0]},${gap[1]}`;
	return cells.has(id) ? id : void 0;
}
// ../edsaperia/castle/src/floorplan/climbingTower.ts
/** The room of its window is no higher than this, however high the castle: it is to be on the way in, not a climb down again. */
var HIGHEST$2 = 4;
var LOW$4 = 3;
/** Open cells wanted straight out from it. */
var AIR$1 = 3;
/** On the front it stands this far to the side of the gate, clear of its towers and of the road, and nowhere is it nearer than that to a gate. */
var OFF_GATE = 9;
/** It keeps this far from the way of a secret passage under the ground, to its middle. */
var OFF_PASSAGE = 5;
/** No more cells than this from its door to the climber's first stop. The window's own way is a few longer (`src/castle/climbWindow.ts`). */
var FURTHEST$2 = 26;
/** Cells along the wall. The narrow one is for a wall with few long flat stretches, such as one with eight sides: a wide one is worth so many cells more of a walk. */
var WIDTHS = [
	{
		asides: [
			-1,
			0,
			1
		],
		dearer: 0
	},
	{
		asides: [0, 1],
		dearer: 8
	},
	{
		asides: [-1, 0],
		dearer: 8
	}
];
/** What each unit that it stands behind the front is worth, in cells walked from it: one is to see it from the road. */
var BEHIND = .25;
var range$4 = (count) => Array.from({ length: count }, (_, i) => i);
var key = (floor, cell) => `${floor} ${cell}`;
/** How many cells it is on foot from a room to every other place, but not through the top room. */
function walkFrom$1({ rooms, openings, stairs }, room) {
	const next = /* @__PURE__ */ new Map();
	const join = (one, other) => {
		for (const [from, to] of [[one, other], [other, one]]) next.set(from, [...next.get(from) ?? [], to]);
	};
	for (const { floor, between: [one, other] } of openings) join(key(floor, one), key(floor, other));
	for (const { bottom, top } of stairs) join(key(bottom.floor, bottom.cell), key(top.floor, top.cell));
	const top = rooms.find(({ kind }) => kind === "topRoom");
	const isShut = new Set(room === top ? [] : range$4(top.floorsHigh).flatMap((i) => top.cells.map((cell) => key(top.floor + i, cell))));
	const steps = new Map(room.cells.map((cell) => [key(room.floor, cell), 0]));
	for (const [here, far] of steps) for (const there of next.get(here) ?? []) if (!steps.has(there) && !isShut.has(there)) steps.set(there, far + 1);
	return steps;
}
/** A plan with the tower on it, if its critical route has somebody come in by a window and there is a place for it. Otherwise the plan as it is. */
function withClimbingTower(plan) {
	const { stops } = plan.critical ?? { stops: [] };
	const who = stops.find(({ asked }) => asked.wayIn === "by a window")?.asked.who;
	const first = stops.find((stop) => stop.given && stop.asked.who === who && !stop.asked.wayIn);
	if (who === void 0 || !first?.given) return plan;
	const walk = walkFrom$1(plan, plan.rooms.find(({ id }) => id === first.room));
	const { cuts } = plan.floors[0];
	const cells = planCellsOf(cuts);
	const lattice = makeLattice(Math.ceil(cuts.columns / 2) + 2);
	const id = (cell) => cellId(lattice, cell);
	const byId = new Map(range$4(lattice.count).map((cell) => [id(cell), cell]));
	const octagons = new Set([...cells.values()].filter(({ cell }) => cell.shape === "octagon").map((one) => byId.get(one.id)));
	const built = /* @__PURE__ */ new Set([...plan.rooms.flatMap((room) => room.cells), ...plan.floors.flatMap(({ solid }) => solid)]);
	const below = new Set(plan.rooms.filter(({ floor }) => floor < 1).flatMap((room) => room.cells));
	const walks = new Map(plan.rooms.filter(({ kind }) => kind === "wallWalk").flatMap(({ floor, cells: own }) => own.map((cell) => [cell, floor])));
	const { angle, halfWidth } = plan.channel ?? {
		angle: 0,
		halfWidth: -1e400
	};
	/** Whether nothing stands on a cell, and it is dry. Beyond the grid is open land. */
	const isOpen = (cell) => {
		if (cell < 0) return true;
		const [x, y] = centreOf(lattice, cell);
		return !built.has(id(cell)) && Math.abs(y * Exact.cos(angle) - x * Exact.sin(angle)) > halfWidth + 2;
	};
	const gates = plan.gates.map(({ edge: [p, q] }) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
	const passage = plan.underground?.wayUnder;
	const [front] = gates;
	const { inward } = plan.gate;
	let best;
	for (const [cell, floor] of walks) {
		const door = byId.get(cell);
		const far = walk.get(key(floor, cell));
		if (far === void 0 || far > FURTHEST$2) continue;
		for (const [i, [oa, ob]] of DIRECTIONS.entries()) for (const { asides, dearer } of WIDTHS) {
			const [sa, sb] = DIRECTIONS[(i + 1) % 4];
			const at = (aside, out) => lattice.at(lattice.a(door) + sa * aside + oa * out, lattice.b(door) + sb * aside + ob * out);
			const wall = asides.map((aside) => at(aside, 0));
			const own = [1, 2].flatMap((out) => asides.map((aside) => at(aside, out)));
			if (!wall.every((one) => one >= 0 && walks.get(id(one)) === floor && !octagons.has(one) && !below.has(id(one)))) continue;
			const besides = [asides[0] - 1, asides.at(-1) + 1].flatMap((aside) => (dearer === 0 ? [1, 2] : [2]).map((out) => at(aside, out)));
			if (![
				...own,
				...besides,
				...range$4(AIR$1).flatMap((out) => asides.map((aside) => at(aside, 3 + out)))
			].every(isOpen)) continue;
			if (own.some((one) => one < 0 || cells.get(id(one))?.cell.shape !== "tiltedSquare")) continue;
			const [[ax, ay], [bx, by]] = [centreOf(lattice, own[0]), centreOf(lattice, own.at(-1))];
			const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
			if (gates.some(([gx, gy]) => Math.hypot(x - gx, y - gy) < OFF_GATE)) continue;
			if (passage) {
				const [px, py] = [x - passage.edge[0][0], y - passage.edge[0][1]];
				if (px * passage.out[0] + py * passage.out[1] > 0 && Math.abs(px * passage.out[1] - py * passage.out[0]) < OFF_PASSAGE) continue;
			}
			const off = (one) => {
				const [cx, cy] = centreOf(lattice, one);
				return Math.hypot(cx - front[0], cy - front[1]);
			};
			const [stair] = own.slice(0, asides.length).filter((one, k) => asides[k] !== 0 && lattice.neighbours[one].every((n) => !octagons.has(n))).sort((p, q) => off(q) - off(p));
			if (stair === void 0) continue;
			const behind = (x - front[0]) * inward[0] + (y - front[1]) * inward[1];
			const cost = far + dearer + BEHIND * Math.max(0, behind);
			if (!best || cost < best.cost - 1e-9) best = {
				cost,
				own,
				door,
				foot: at(0, 1),
				floor,
				stair
			};
		}
	}
	if (!best) return plan;
	const { own, door, foot, floor: entry, stair } = best;
	const to = Math.min(plan.floors.length, Math.max(entry + 1, Math.min(HIGHEST$2, plan.recipe.floors)));
	const [u, v] = [lattice.a(stair) - lattice.b(stair), lattice.a(stair) + lattice.b(stair)];
	const newCuts = makeCutMap(cuts, (column, row) => column >= u - 1 && column <= u && row >= v - 1 && row <= v ? u % 2 === 0 ? "octagon" : "offset" : cutAt(cuts, column, row));
	const isStair = /* @__PURE__ */ new Set([stair]);
	const left = own.filter((cell) => cell !== stair);
	const lastOf = (kind) => Math.max(0, ...plan.rooms.filter((room) => room.kind === kind).map((room) => Number(room.id.split("-")[1])));
	const [chambers, towers] = [lastOf("chamber"), lastOf("stairTower")];
	const storeys = range$4(to - entry + 1).map((i) => entry + i);
	const plain = {
		openToSky: false,
		place: null,
		connection: null
	};
	const rooms = storeys.map((floor, i) => ({
		id: `chamber-${chambers + i + 1}`,
		kind: "chamber",
		floor,
		floorsHigh: 1,
		cells: left.map(id),
		...plain
	}));
	const stairs = {
		id: `stairTower-${towers + 1}`,
		kind: "stairTower",
		floor: entry,
		floorsHigh: storeys.length,
		cells: [id(stair)],
		...plain
	};
	const way = (floor, kind, one, other) => ({
		floor,
		kind,
		between: [id(one), id(other)],
		edge: sharedEdge(lattice, isStair, one, other)
	});
	return {
		...plan,
		floors: plan.floors.map((one) => ({
			...one,
			cuts: newCuts,
			solid: one.floor < entry ? [...one.solid, ...own.map(id)] : one.solid
		})),
		rooms: [
			...plan.rooms,
			...rooms,
			stairs
		],
		openings: [
			...plan.openings,
			way(entry, "doorway", door, foot),
			...storeys.flatMap((floor) => [way(floor, "doorway", foot, stair), ...left.flatMap((one, i) => left.slice(i + 1).filter((other) => lattice.neighbours[one].includes(other)).map((other) => way(floor, "open", one, other)))])
		],
		stairs: [...plan.stairs, ...storeys.slice(1).map((floor) => ({
			kind: "spiral",
			room: stairs.id,
			bottom: {
				floor: floor - 1,
				cell: id(stair)
			},
			top: {
				floor,
				cell: id(stair)
			}
		}))],
		climbingTower: {
			rooms: rooms.map((room) => room.id),
			window: rooms[(plan.recipe.climbingTower === "low" ? Math.min(to, Math.max(entry + 1, LOW$4)) : to) - entry].id,
			stair: stairs.id,
			cells: own.map(id),
			entry,
			to
		}
	};
}
// ../edsaperia/castle/src/floorplan/crossings.ts
/**
* Every such place. Stairs do not count: a route has to be walking along on both floors. Nor does the gate hall, which
* all the routes share.
*/
function findCrossings(plan) {
	const left = new Set(plan.rooms.flatMap(({ kind, cells, floor }) => kind === "stairTower" || kind === "straightStair" ? cells.flatMap((cell) => [`${floor}/${cell}`, `${floor + 1}/${cell}`]) : kind === "gateHall" ? cells.map((cell) => `${floor}/${cell}`) : []));
	const walked = /* @__PURE__ */ new Map();
	plan.routes.forEach((route, i) => {
		for (const { floor, cell } of route) {
			const key = `${floor}/${cell}`;
			if (!left.has(key)) walked.set(key, [...walked.get(key) ?? [], i]);
		}
	});
	return plan.routes.flatMap((route, over) => route.flatMap(({ floor, cell }) => left.has(`${floor}/${cell}`) ? [] : (walked.get(`${floor - 1}/${cell}`) ?? []).filter((under) => under !== over).map((under) => ({
		cell,
		floor,
		over,
		under
	}))));
}
// ../edsaperia/castle/src/floorplan/corridors.ts
/** A castle has used up its searching without being finished. */
var OutOfEffort = class extends Error {};
var ROUNDS = 24;
/** What a turn costs, against 1 for a cell. */
var TURN = .6;
/** One that is to go over certain cells may cost so much more than the cheapest: some eight cells, and is mostly shorter on foot all the same. */
var OVER$1 = 16;
/** What it costs to run beside another corridor, which leaves no space between for rooms to hang from either. */
var BESIDE$1 = .7;
/**
* Finds corridors that share no cell with each other, or returns null if it cannot.
*
* The corridors first go where they like, and may overlap. Then those that overlap are found again, round after
* round, with shared cells dearer each time, until each cell is left to the corridor that needs it most. (This is how
* circuit boards are routed: "negotiated congestion".) Two groups already side by side need no corridor: an empty list.
*
* With a symmetry about the middle, `imagesOf` lists each cell with its images. A corridor then takes the images of its
* cells too, so that it keeps clear of its own images and the others'.
*/
function findCorridors(lattice, nets, costOf, effort, rng, imagesOf) {
	const { neighbours, count } = lattice;
	const own = new Float64Array(count);
	for (let cell = 0; cell < count; cell++) own[cell] = costOf(cell) + rng() * .5;
	const history = new Float64Array(count);
	const users = new Uint8Array(count);
	/** How many corridor cells are right beside each cell. */
	const beside = new Uint8Array(count);
	const mark = (path, change) => {
		for (const one of path) for (const cell of imagesOf ? imagesOf[one] : [one]) {
			users[cell] += change;
			for (const n of neighbours[cell]) if (n >= 0) beside[n] += change;
		}
	};
	const cost = new Float64Array(count);
	const search = makeSearch(lattice, cost);
	const tables = /* @__PURE__ */ new Map();
	const allowed = nets.map(({ allowed: rule }) => {
		const known = tables.get(rule);
		if (known) return known;
		const table = new Uint8Array(count);
		for (let cell = 0; cell < count; cell++) table[cell] = rule(cell) ? 1 : 0;
		tables.set(rule, table);
		return table;
	});
	const touching = (net) => !net.ownCells && net.to !== null && net.from.some((cell) => neighbours[cell].some((n) => net.to.includes(n)));
	const found = nets.map(() => []);
	let waiting = nets.flatMap((net, i) => touching(net) ? [] : [i]);
	for (let round = 0; round < ROUNDS; round++) {
		const crowding = .5 * Exact.pow(1.35, round);
		for (const i of waiting) {
			if (effort.left-- <= 0) throw new OutOfEffort();
			mark(found[i], -1);
			for (let cell = 0; cell < count; cell++) cost[cell] = (own[cell] + history[cell] + BESIDE$1 * beside[cell]) * (1 + crowding * users[cell]);
			const cheapest = search(nets[i], allowed[i]);
			const path = cheapest && nets[i].over ? searchOver(lattice, cost, nets[i], allowed[i], costOfPath(lattice, cost, cheapest) + OVER$1) ?? cheapest : cheapest;
			if (!path) return null;
			mark(path, 1);
			found[i] = path;
		}
		if (round === 0 && waiting.length > 1) continue;
		waiting = found.flatMap((path, i) => path.some((cell) => users[cell] > 1) ? [i] : []);
		if (waiting.length === 0) return found;
		for (let cell = 0; cell < count; cell++) if (users[cell] > 1) history[cell] += .5;
	}
	return null;
}
/**
* The cheapest way for one corridor (Dijkstra), where each cell costs what `cost` says at the time. The direction it came
* from is part of the state, so that turns can cost.
*/
function makeSearch(lattice, cost) {
	const { neighbours, besides, count } = lattice;
	const states = count * 4;
	const best = new Float64Array(states);
	const cameFrom = new Int32Array(states);
	const goal = new Uint8Array(count);
	const heap = new Heap();
	const reach = (state, sum, from) => {
		if (sum >= best[state]) return;
		best[state] = sum;
		cameFrom[state] = from;
		heap.push(sum, state);
	};
	return (net, allowed) => {
		best.fill(1e400);
		goal.fill(0);
		heap.clear();
		if (net.to) {
			for (const cell of net.to) for (const n of neighbours[cell]) if (n >= 0) goal[n] = 1;
		} else for (let cell = 0; cell < count; cell++) if (net.isEnd ? net.isEnd(cell) : lattice.b(cell) === 0) goal[cell] = 1;
		for (const cell of net.from) neighbours[cell].forEach((n, way) => {
			if (n >= 0 && allowed[n]) reach(n * 4 + way, cost[n], -1);
		});
		while (heap.size > 0) {
			const sum = heap.leastKey;
			const state = heap.pop();
			if (sum > best[state]) continue;
			const [cell, way] = [state >> 2, state & 3];
			if (goal[cell]) {
				const path = [];
				for (let s = state; s >= 0; s = cameFrom[s]) path.push(s >> 2);
				return path.reverse();
			}
			for (let turn = 0; turn < 4; turn++) {
				const n = besides[cell * 4 + turn];
				if (n >= 0 && allowed[n]) reach(n * 4 + turn, sum + cost[n] + (turn === way ? 0 : TURN), state);
			}
		}
		return null;
	};
}
/** What a corridor costs as `makeSearch` counts it. */
function costOfPath({ neighbours }, cost, path) {
	const way = (i) => neighbours[path[i - 1]].indexOf(path[i]);
	return path.reduce((sum, cell, i) => sum + cost[cell] + (i > 1 && way(i) !== way(i - 1) ? TURN : 0), 0);
}
/**
* The cheapest way for one corridor that goes straight over one of the cells in `net.over`: in on one side and out on the
* one across. The same search, with three layers: before that cell, on it, and after it. Null if there is none for `most`.
*/
function searchOver({ neighbours, besides, count }, cost, net, allowed, most) {
	const best = new Float64Array(count * 12).fill(1e400);
	const cameFrom = new Int32Array(count * 12);
	const heap = new Heap();
	const isEnd = (cell, way, layer) => {
		if (layer === 0) return false;
		if (!net.to) return layer === 2 && net.isEnd !== void 0 && net.isEnd(cell);
		return layer === 2 ? neighbours[cell].some((n) => net.to.includes(n)) : net.to.includes(besides[cell * 4 + way]);
	};
	const reach = (cell, way, layer, sum, from) => {
		const state = (cell * 4 + way) * 3 + layer;
		if (sum > most || sum >= best[state]) return;
		[best[state], cameFrom[state]] = [sum, from];
		heap.push(sum, state);
	};
	const into = (cell, way, layer, sum, from) => {
		reach(cell, way, layer, sum, from);
		if (layer === 0 && net.over(cell)) reach(cell, way, 1, sum, from);
	};
	for (const cell of net.from) neighbours[cell].forEach((n, way) => {
		if (n >= 0 && allowed[n]) into(n, way, 0, cost[n], -1);
	});
	while (heap.size > 0) {
		const sum = heap.leastKey;
		const state = heap.pop();
		if (sum > best[state]) continue;
		const layer = state % 3;
		const [cell, way] = [Math.floor(state / 12), Math.floor(state / 3) % 4];
		if (isEnd(cell, way, layer)) {
			const path = [];
			for (let s = state; s >= 0; s = cameFrom[s]) path.push(Math.floor(s / 12));
			return new Set(path).size === path.length ? path.reverse() : null;
		}
		for (let turn = 0; turn < 4; turn++) {
			const n = besides[cell * 4 + turn];
			if (n < 0 || !allowed[n] || layer === 1 && turn !== way) continue;
			into(n, turn, layer === 0 ? 0 : 2, sum + cost[n] + (turn === way ? 0 : TURN), state);
		}
	}
	return null;
}
/** A binary heap: the smallest key first. Which of two equal keys comes first decides between corridors, so it must not change. */
var Heap = class {
	keys = [];
	values = [];
	size = 0;
	clear() {
		this.size = 0;
	}
	get leastKey() {
		return this.keys[0];
	}
	push(key, value) {
		const { keys, values } = this;
		let i = this.size++;
		while (i > 0) {
			const up = i - 1 >> 1;
			if (keys[up] <= key) break;
			keys[i] = keys[up];
			values[i] = values[up];
			i = up;
		}
		keys[i] = key;
		values[i] = value;
	}
	/** Takes the value with the least key. */
	pop() {
		const { keys, values } = this;
		const top = values[0];
		const size = --this.size;
		const key = keys[size];
		const value = values[size];
		for (let i = 0;;) {
			let least = 2 * i + 1;
			if (least + 1 < size && keys[least + 1] < keys[least]) least++;
			if (least >= size || keys[least] >= key) {
				keys[i] = key;
				values[i] = value;
				return top;
			}
			keys[i] = keys[least];
			values[i] = values[least];
			i = least;
		}
	}
};
/** The longest block that is carried on arches, in cells. */
var LONGEST_ARCH = 9;
/** This castle can't have a grand thing it was asked for; another try may find the space. */
var NoSpace = class extends Error {};
/** How many storeys over the castle's top floor its great towers may use. */
function storeysAbove({ greatTowers, towerRise, scales, magic }) {
	if (greatTowers === 0 && scales < 2) return 0;
	return (greatTowers > 0 || scales >= 3 ? towerRise : 0) + 1 + (magic >= 3 ? 3 : 0);
}
/**
* The next size down of an eight-sided block: smaller by 1 + √2, the width of an octagon with sides of 1. The sizes
* that come out nearly even are 12, 5, 2 and 1 cells out to a straight side, and 17, 7, 3 and 1 slantwise.
*/
var nextScale = (deep) => Math.round(deep / (1 + Math.SQRT2));
/** Whether a cell this far from the middle is in the eight-sided block that reaches `deep` cells out. */
var isInEightSided = (deep, a, b) => Math.max(Math.abs(a), Math.abs(b)) <= deep && Math.abs(a) + Math.abs(b) <= Math.round(deep * Math.SQRT2);
/** Its eight corners, each a cell. */
function eightCorners(deep) {
	const side = Math.round(deep * Math.SQRT2) - deep;
	return [
		[deep, side],
		[deep, -side],
		[-deep, side],
		[-deep, -side],
		[side, deep],
		[side, -deep],
		[-side, deep],
		[-side, -deep]
	];
}
var block$1 = (from, to) => Array.from({ length: (to - from + 1) ** 2 }, (_, i) => [from + Math.floor(i / (to - from + 1)), from + i % (to - from + 1)]);
var eightSided = (deep) => block$1(-deep, deep).filter(([a, b]) => isInEightSided(deep, a, b));
var CORNERS$1 = [
	[1, 1],
	[1, -1],
	[-1, 1],
	[-1, -1]
];
var ROUND$4 = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
];
var SQUARE_TOWER = {
	cells: block$1(0, 1),
	octagons: [[0, 0], [1, 1]],
	turrets: [],
	climb: [
		[0, 1],
		[0, 0],
		[1, 1]
	]
};
var LARGE_SQUARE_TOWER = {
	cells: block$1(-1, 1),
	octagons: [...CORNERS$1, [0, 0]],
	turrets: CORNERS$1,
	climb: [
		[0, 1],
		[0, 0],
		[1, 1]
	]
};
/** Four octagons round a diamond. */
var CLOVER_TOWER = {
	cells: [[0, 0], ...ROUND$4],
	octagons: ROUND$4,
	turrets: [],
	climb: [
		[0, 0],
		[1, 0],
		[0, 1]
	]
};
var EIGHT_SIDED_TOWER = {
	cells: eightSided(2),
	octagons: [
		...eightCorners(2),
		[1, 0],
		[0, 1]
	],
	turrets: eightCorners(2),
	climb: [
		[0, 0],
		[1, 0],
		[0, 1]
	]
};
/** What stands on a tower by magic: three cells across, on a stem of two. */
var UPPER = block$1(-1, 1);
var STEM = block$1(0, 1);
var range$3 = (from, to) => Array.from({ length: Math.max(to - from + 1, 0) }, (_, i) => from + i);
/** Puts the great towers, the halls and the arches down, before the routes: they go round, along and under them. */
function placeGrandThings(site) {
	const { recipe, copies } = site;
	const towers = Math.max(recipe.greatTowers, recipe.scales >= 3 ? 1 : 0);
	for (let i = 0; i < Math.ceil(towers / copies); i++) placeTower(site);
	const halls = {
		usual: 0,
		large: 1,
		grand: recipe.criticalRoute ? 0 : 2
	}[recipe.roomSizes];
	for (let i = 0; i < Math.ceil(halls / copies); i++) placeHall(site);
	for (let i = 0; i < Math.ceil(recipe.greatArches / copies); i++) placeArch(site);
}
var at = ({ lattice }, anchor, offsets) => offsets.map(([a, b]) => lattice.at(lattice.a(anchor) + a, lattice.b(anchor) + b));
/** Whether nothing has these cells yet, and nothing carried over air is above them. */
var areClear = ({ building }, cells, floors) => cells.every((cell) => cell >= 0 && building.curtain[cell] === 0 && building.spanFrom[cell] === 0 && floors.every((floor) => building.isFree(floor, cell)));
var pick = (rng, choices) => choices[Math.floor(rng() * choices.length)];
/** A great tower: apart from the others, and where the castle is low, so that it stands out from top to bottom. */
function placeTower(site) {
	const { building, lattice, walls, region, recipe, rng } = site;
	const isStacked = recipe.magic >= 3;
	const shapes = recipe.scales >= 3 ? [EIGHT_SIDED_TOWER] : isStacked ? [LARGE_SQUARE_TOWER, EIGHT_SIDED_TOWER] : [
		SQUARE_TOWER,
		LARGE_SQUARE_TOWER,
		CLOVER_TOWER,
		EIGHT_SIDED_TOWER
	];
	const inside = new Set(region);
	const hall = new Set(walls.hall);
	const floors = range$3(1, building.mainFloors);
	const to = building.mainFloors + 1 + Math.floor(rng() * recipe.towerRise);
	let best = null;
	const first = Math.floor(rng() * shapes.length);
	for (const [i] of shapes.entries()) {
		const shape = shapes[(first + i) % shapes.length];
		for (const anchor of region) {
			const cells = at(site, anchor, shape.cells);
			if (!cells.every((cell) => inside.has(cell) && !building.channel[cell]) || !areClear(site, cells, floors)) continue;
			if (cells.some((cell) => floors.some((floor) => site.isKeptClear(floor, cell)))) continue;
			if (cells.some((cell) => lattice.neighbours[cell].some((n) => hall.has(n))) || !site.mayHold(cells)) continue;
			if (!at(site, anchor, shape.octagons).every((cell) => building.canBeOctagon(cell))) continue;
			const near = building.towers.reduce((sum, tower) => sum + Math.max(0, 8 - Math.min(...tower.cells.map((cell) => Math.abs(lattice.a(cell) - lattice.a(anchor)) + Math.abs(lattice.b(cell) - lattice.b(anchor))))), 0);
			const mean = (of) => cells.reduce((sum, cell) => sum + of(cell), 0) / cells.length;
			const score = 1.2 * mean((cell) => building.height[cell]) + .8 * mean((cell) => walls.depth[cell]) + 2 * near + 3 * rng();
			if (!best || score < best.score) best = {
				score,
				shape,
				anchor
			};
		}
		if (best) break;
	}
	if (!best) throw new NoSpace("no space for a great tower");
	const { shape, anchor } = best;
	const cells = at(site, anchor, shape.cells);
	for (const cell of at(site, anchor, shape.octagons)) building.addOctagon(cell);
	const [landing, one, other] = at(site, anchor, shape.climb);
	const climb = {
		landing,
		stairs: [one, other]
	};
	const stem = at(site, anchor, STEM);
	const turrets = at(site, anchor, shape.turrets).filter((cell) => !isStacked || !stem.includes(cell));
	building.addTower({
		cells,
		from: 1,
		to,
		turrets,
		stem: null,
		climb
	});
	if (isStacked) building.addTower({
		cells: at(site, anchor, UPPER),
		from: to + 2,
		to: to + 3,
		turrets: [],
		stem,
		climb
	});
}
/** The shapes of the largest halls: long ones, broad ones, a cross and an L. */
var HALLS = [
	...[
		[3, 6],
		[6, 3],
		[3, 7],
		[7, 3],
		[4, 5],
		[5, 4],
		[3, 5],
		[5, 3]
	].map(([deep, wide]) => range$3(0, deep - 1).flatMap((a) => range$3(0, wide - 1).map((b) => [a, b]))),
	block$1(-2, 2).filter(([a, b]) => Math.abs(a) < 2 || Math.abs(b) < 1).filter(([a, b]) => Math.abs(b) < 2 || Math.abs(a) < 1),
	block$1(0, 4).filter(([a, b]) => a < 2 || b < 2)
];
/** A hall several floors high, with rooms over it if the castle goes on above. */
function placeHall(site) {
	const { building, lattice, region, recipe, rng } = site;
	const inside = new Set(region);
	const main = building.mainFloors;
	const most = Math.min(recipe.roomSizes === "grand" ? 4 : 3, main - 1);
	const floorsHigh = Math.max(1, most - Math.floor(rng() * 2));
	for (const offsets of [
		pick(rng, HALLS),
		pick(rng, HALLS),
		HALLS[6],
		HALLS[7],
		block$1(-1, 1)
	]) {
		let best = null;
		for (const anchor of region) for (const floor of range$3(1, Math.min(2, main - floorsHigh))) {
			const cells = at(site, anchor, offsets);
			const floors = range$3(floor, floor + floorsHigh - 1);
			if (!cells.every((cell) => inside.has(cell)) || !areClear(site, cells, floors) || !site.mayHold(cells)) continue;
			if (cells.some((cell) => floors.some((on) => site.isKeptClear(on, cell)))) continue;
			const low = cells.filter((cell) => building.height[cell] < floor + floorsHigh).length;
			const besideCourt = cells.some((cell) => lattice.neighbours[cell].some((n) => building.height[n] === 0)) ? -2 : 0;
			const score = .5 * low + besideCourt + 2 * floor + 3 * rng();
			if (!best || score < best.score) best = {
				score,
				cells,
				floor
			};
		}
		if (!best) continue;
		const { cells, floor } = best;
		building.buildUnder(cells, Math.min(main, floor + floorsHigh));
		const room = building.addRoom("greatHall", floor, cells, { floorsHigh });
		for (const cell of building.withImages([cells[0]])) building.unhung.add(building.owner[floor][cell]);
		building.unhung.add(room);
		return;
	}
	throw new NoSpace("no space for a great hall");
}
/** For an arch with its rooms from `low` up to `to`: the cells it can pass over, and those its ends can stand on. */
function archGround(site, low, to) {
	const { building, lattice, region } = site;
	const [spans, supports] = [new Uint8Array(lattice.count), new Uint8Array(lattice.count)];
	for (const cell of region) {
		const height = building.height[cell];
		if (height <= low - 2 && areClear(site, [cell], range$3(Math.max(2, height + 1), to)) && range$3(2, to).every((floor) => !site.isKeptClear(floor, cell))) spans[cell] = 1;
		if (building.spanFrom[cell] === 0 && building.owner[1][cell] < 0 && range$3(1, low - 1).every((floor) => building.isFree(floor, cell))) supports[cell] = 1;
	}
	return {
		spans,
		supports
	};
}
/**
* A block of rooms carried over open ground, or over the roof of something low, from one tall part of the castle to
* another. Where there is nothing tall enough at one end, a support is built there from the ground up.
*/
function placeArch(site) {
	const { building, lattice, region, recipe, rng } = site;
	const isMagic = recipe.magic >= 1;
	const main = building.mainFloors;
	const from = 3 + Math.floor(rng() * Math.min(main - 2, 3));
	let best = null;
	for (const low of range$3(3, Math.min(main, 6))) {
		const to = Math.min(main, low + Math.floor(rng() * 3));
		const { spans, supports: holds } = archGround(site, low, to);
		const canSpan = (cell) => cell >= 0 && spans[cell] === 1;
		const canSupport = (cell) => cell >= 0 && holds[cell] === 1;
		for (const along of ["a", "b"]) {
			const step = (cell, forward, aside) => along === "a" ? lattice.at(lattice.a(cell) + forward, lattice.b(cell) + aside) : lattice.at(lattice.a(cell) + aside, lattice.b(cell) + forward);
			for (const corner of region) {
				if (!canSpan(corner)) continue;
				/** Whether a row across the block, so far along, is all of one sort. */
				const isRow = (i, width, may) => {
					for (let j = 0; j < width; j++) if (!may(step(corner, i, j))) return false;
					return true;
				};
				for (const width of [
					2,
					3,
					4
				]) {
					if (!isRow(-1, width, canSupport)) continue;
					for (let length = 1; length <= LONGEST_ARCH; length++) {
						if (!isRow(length - 1, width, canSpan)) break;
						if (length < 2 || width * length < 6 || !isRow(length, width, canSupport)) continue;
						const across = range$3(0, width - 1);
						const supports = [-1, length].flatMap((i) => across.map((j) => step(corner, i, j)));
						const cells = across.flatMap((j) => range$3(0, length - 1).map((i) => step(corner, i, j)));
						if (!site.mayHold([...cells, ...supports])) continue;
						const missing = supports.reduce((sum, cell) => sum + Math.max(0, low - building.height[cell]), 0);
						const overCourt = cells.filter((cell) => building.height[cell] === 0).length / cells.length;
						const score = 1.5 * Math.abs(low - from) + .8 * missing - 1.1 * Math.min(length, isMagic ? 9 : 6) - 2 * overCourt - .4 * width + 4 * rng();
						if (best && score >= best.score) continue;
						const bays = isMagic ? 1 : Math.ceil(length / 3);
						best = {
							score,
							supports,
							arch: {
								cells,
								from: low,
								to,
								along,
								length,
								width,
								bays,
								isMagic
							}
						};
					}
				}
			}
		}
	}
	if (!best) throw new NoSpace("no space for a great arch");
	building.buildSupport(best.supports, best.arch.to);
	building.addArch(best.arch);
}
// ../edsaperia/castle/src/floorplan/layOut.ts
var rect = (deep, wide, b0 = 0) => ({ cells: Array.from({ length: deep * wide }, (_, i) => [i % deep, b0 + Math.floor(i / deep)]) });
/** Four octagons round the diamond between them. */
var ROUND$3 = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
];
var OCTAGON_HALL = {
	cells: [[0, 0], ...ROUND$3],
	octagons: ROUND$3
};
var HALF_OCTAGON_HALL = {
	cells: [
		[0, 0],
		[1, 0],
		[-1, 0],
		[0, -1]
	],
	octagons: [
		[1, 0],
		[-1, 0],
		[0, -1]
	]
};
/** Two such halls run together along a, sharing an octagon in the middle: more sides, for more ways in. */
var LONG_OCTAGONS = [
	[0, 0],
	[2, 0],
	[-2, 0],
	[1, 1],
	[1, -1],
	[-1, 1],
	[-1, -1]
];
var LONG_HALL = {
	cells: [
		...LONG_OCTAGONS,
		[1, 0],
		[-1, 0]
	],
	octagons: LONG_OCTAGONS
};
var HALF_LONG_HALL = {
	cells: [
		...LONG_OCTAGONS,
		[1, 0],
		[-1, 0]
	].filter(([, b]) => b <= 0),
	octagons: LONG_OCTAGONS.filter(([, b]) => b <= 0)
};
var ROOM_SHAPES = [
	rect(2, 2),
	rect(2, 2),
	rect(2, 3),
	rect(3, 2),
	rect(3, 3),
	rect(2, 4),
	OCTAGON_HALL,
	{
		cells: [[0, 0]],
		octagons: [[0, 0]]
	}
];
/**
* Rooms for the stops of a critical route, by what they are for. A chapel is three cells wide and four or five long, with
* an octagon for its apse in the middle of its far end, or else a plain long room.
*/
var APSED = [4, 5].flatMap((long) => [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
].map(([da, db]) => {
	const along = (i, j) => [i * da - j * db, i * db + j * da];
	return {
		cells: [...Array.from({ length: long * 3 }, (_, k) => along(Math.floor(k / 3), k % 3 - 1)), along(long, 0)],
		octagons: [along(long, 0)]
	};
}));
var LONG$3 = [
	rect(2, 4),
	rect(4, 2),
	rect(2, 3),
	rect(3, 2)
];
var AMPLE = [rect(2, 3), rect(3, 2)];
var STOP_SHAPES = {
	chapel: [...APSED, ...LONG$3],
	"great hall": [
		rect(3, 4),
		rect(4, 3),
		rect(3, 3),
		...LONG$3
	],
	"bath room": [
		rect(2, 2),
		rect(2, 3),
		rect(3, 2)
	]
};
/**
* In a castle of grand rooms (`roomSizes: 'grand'`), the rooms of state that its stops are first tried in, larger than any
* other castle's: a great hall, a long gallery for the portraits, a library, the best bedchamber. Where there is no space,
* they are the same as anywhere else.
*/
var GRAND_STOP_SHAPES = {
	"great hall": [
		rect(4, 5),
		rect(5, 4),
		rect(3, 6),
		rect(6, 3),
		rect(3, 5),
		rect(5, 3)
	],
	"portrait gallery": [
		rect(2, 6),
		rect(6, 2),
		rect(2, 5),
		rect(5, 2)
	],
	library: [rect(3, 4), rect(4, 3)],
	"best bedchamber": [rect(3, 3)],
	"guard room": [rect(3, 3)],
	"games room": [
		rect(3, 3),
		rect(2, 4),
		rect(4, 2)
	],
	study: [
		rect(3, 3),
		rect(2, 4),
		rect(4, 2)
	]
};
/** The rooms that are a castle's grand feature, the largest first, and the most storeys that each rises. */
var FEATURES$1 = {
	"great hall": {
		shapes: [
			rect(3, 7),
			rect(7, 3),
			rect(3, 6),
			rect(6, 3),
			rect(3, 5),
			rect(5, 3)
		],
		high: 3
	},
	"hall over water": {
		shapes: [
			rect(3, 7),
			rect(7, 3),
			rect(3, 6),
			rect(6, 3),
			rect(3, 5),
			rect(5, 3),
			rect(3, 4),
			rect(4, 3),
			rect(3, 3)
		],
		high: 2
	},
	mill: {
		shapes: [
			rect(3, 3),
			rect(2, 3),
			rect(3, 2),
			rect(2, 2)
		],
		high: 1
	},
	"great kitchen": {
		shapes: [
			rect(3, 4),
			rect(4, 3),
			rect(3, 3),
			rect(2, 4),
			rect(4, 2),
			rect(2, 3),
			rect(3, 2)
		],
		high: 1
	},
	"great tower": {
		shapes: [{
			...rect(3, 3),
			octagons: [
				[0, 0],
				[0, 2],
				[2, 0],
				[2, 2]
			]
		}],
		high: 1e400
	}
};
/** The least cells of a hall over water that are over it. */
var OVER_WATER$1 = 6;
/** How many cells of a longer way each cell more over the water is worth. */
var WORTH_OF_WATER = .6;
/** A crossing's room with space to put things aside, the largest first. */
var ROOMY$1 = [
	rect(4, 4),
	rect(3, 5),
	rect(5, 3),
	rect(3, 4),
	rect(4, 3)
];
/** A great hall is laid over the great kitchen on the floor below, so that what is cooked goes straight up: over so many of its cells where it can be, or else over two. */
var OVER = 4;
/** Three cells wide if one fits: in a narrower one, with a way along both its rows, there is no place for a table. */
var OVER_KITCHEN = [[
	rect(3, 4),
	rect(4, 3),
	rect(3, 3)
], [
	rect(2, 3),
	rect(3, 2),
	rect(2, 4),
	rect(4, 2)
]];
var LEAST = [
	rect(2, 2),
	rect(1, 3),
	rect(3, 1)
];
/** Rooms two storeys high, where there is a floor over them. */
var TALL_STOPS = /* @__PURE__ */ new Set(["chapel", "great hall"]);
/** Rooms that work is done in from the open: by a court, if they can be. */
var BY_COURT = /* @__PURE__ */ new Set([
	"kitchen",
	"stables",
	"store room"
]);
var SMALL_SHAPES = [
	rect(1, 2),
	rect(2, 1),
	rect(1, 1)
];
/** Shapes across the mirror line, as the half that is laid out: the whole room is 3 cells wide. */
var LINE_SHAPES$1 = [
	rect(2, 2, -1),
	rect(3, 2, -1),
	HALF_OCTAGON_HALL
];
var SMALL_LINE_SHAPES = [rect(1, 2, -1), rect(1, 1)];
/** The cells round the middle of an open stairwell, in order: its corners and the cells between. */
var STAIRWELL_RING = [
	[-1, -1],
	[0, -1],
	[1, -1],
	[1, 0],
	[1, 1],
	[0, 1],
	[-1, 1],
	[-1, 0]
];
/** A crossing stands so far over from the one's path towards the other's. */
var LEANS$1 = .3;
/** How many cells of a longer way it is worth to have a room beside the one it is to look down into. */
var TO_LOOK_DOWN = 16;
/** How often a floor is tried with other stairs, its corridors with the same stairs, and what hangs on the same corridors. */
/** How much dearer than a corridor indoors a cell of a narrow bridge over a river or a gorge is: the great bridge is there to be used. */
var NARROW_CROSSING = 6;
var STEP_ATTEMPTS = 4;
var FLOOR_ATTEMPTS = 3;
var HANGING_ATTEMPTS = 8;
/** This castle can't be finished; another try, with other random choices, may be. */
var DeadEnd = class extends Error {};
/** How wide the hall behind the gate is, in cells on either side of its middle. */
var hallHalfWidth = (paths) => paths >= 7 ? 3 : 2;
/** Lays the topology out: the halls and rooms, the stairs, and corridors for every connection. */
function layOut(request) {
	return new LayoutMaker(request).make();
}
var LayoutMaker = class {
	request;
	topology;
	lattice;
	walls;
	building;
	floors;
	mirrored;
	/** What the rooms of a critical route's stops are for, and that of a chapel which is only a wish. */
	stops;
	/** The rooms where two of the crew cross, each with the least block of tilted squares it is to have. */
	crossings;
	/** And how many squares more each would like, off the ways. */
	asides;
	/** Those of them that are to be two storeys high; and the places on the floor above that are to look down into one, and into which. */
	seenFromAbove;
	looksDownOn;
	fromAbove;
	/** The places that are come to by a corridor over open air, if there can be one. */
	overAir;
	/** The stops whose rooms are a grand feature, and which. */
	featureOf;
	/** How often more a place is looked for all over a floor for a chapel that is only a wish. */
	wishesLeft = 2;
	/** Where a chapel is entered: at the end away from its apse. */
	enteredAt = /* @__PURE__ */ new Map();
	/** Which side each place is laid out on. Places missing here are mirror images, and are not laid out. */
	side = /* @__PURE__ */ new Map();
	placeRooms = /* @__PURE__ */ new Map();
	floorOf;
	/** Cells beside the gate hall and the top room, which only corridors may take. */
	keepClear;
	/** The corridor cells before the two doors of each path's stair up from a floor, as rooms, by `path/floor`. */
	stairsFor = /* @__PURE__ */ new Map();
	/** The places on each path, floor by floor: `pathPlaces[path][floor]`. */
	pathPlaces;
	/** The cells rooms may stand on: everything inside the curtain wall, and the gatehouse's stretch of it. */
	region = [];
	hallHalfWidth;
	core = /* @__PURE__ */ new Set();
	scaledKeep = 0;
	/** How far the top room reaches from its middle, along a. */
	topReach;
	stepsLeft;
	gateHall = -1;
	topRoom = -1;
	crown = -1;
	constructor(request, building) {
		this.request = request;
		const { topology, lattice, walls } = request;
		[this.topology, this.lattice, this.walls] = [
			topology,
			lattice,
			walls
		];
		this.floors = topology.floors;
		this.stepsLeft = 12 + 4 * this.floors;
		this.hallHalfWidth = hallHalfWidth(topology.paths.length);
		this.topReach = topology.paths.length >= 7 ? 2 : 1;
		this.mirrored = topology.mirror !== null;
		this.building = building ?? new Building(lattice, this.floors + storeysAbove(request.grand), this.floors);
		this.stops = new Map(topology.places.flatMap(({ id, stop }) => stop ? imagesOfPlace(topology, id).map((own) => [own, stop.purpose]) : []));
		this.featureOf = new Map(topology.places.flatMap(({ id, stop }) => stop?.is ? [[id, stop.is]] : []));
		this.crossings = new Map(topology.places.flatMap(({ id, stop }) => stop?.squares ? [[id, stop.squares]] : []));
		this.asides = new Map(topology.places.flatMap(({ id, stop }) => stop?.aside ? [[id, stop.aside]] : []));
		this.seenFromAbove = new Set(topology.places.flatMap(({ id, stop }) => stop?.isSeenFromAbove ? [id] : []));
		this.looksDownOn = new Map(overlooks(topology).map(({ from, over }) => [from, over]));
		this.fromAbove = new Set(topology.places.flatMap(({ id, stop }) => stop?.isFromAbove ? [id] : []));
		this.overAir = new Set((topology.overAir ?? []).flatMap(({ places }) => places));
		this.floorOf = new Map(topology.places.map(({ id, floor }) => [id, floor]));
		this.keepClear = Array.from({ length: this.floors + 1 }, () => /* @__PURE__ */ new Set());
		const apart = new Set((topology.descents ?? []).flatMap(({ upper, lower }) => [...upper, ...lower]));
		this.pathPlaces = topology.paths.map((path) => {
			const byFloor = Array.from({ length: this.floors + 1 }, () => []);
			for (const id of path.slice(1, -1)) if (!apart.has(id)) byFloor[this.floorOf.get(id)].push(id);
			return byFloor;
		});
	}
	make() {
		this.chooseSides();
		this.findLinks();
		this.buildCurtainWall();
		this.buildGateHall();
		const line = this.linePath();
		if (line === null) this.placeTopRoom();
		else this.layOutLinePath(line);
		this.buildUp();
		this.openGorge();
		this.placeGrandThings();
		this.layOutFrom(1);
		return {
			building: this.building,
			gateHall: this.gateHall,
			topRoom: this.topRoom,
			crown: this.crown,
			core: this.core,
			scaledKeep: this.scaledKeep
		};
	}
	below(count) {
		return Math.floor(this.request.rng() * count);
	}
	between(least, most) {
		return least + this.below(most - least + 1);
	}
	pick(choices) {
		return choices[this.below(choices.length)];
	}
	onSide(cell, side) {
		return this.building.onSide(cell, side);
	}
	/** Which side the paths off the mirror line are laid out on. */
	get pathSide() {
		return this.mirrored ? "half" : "all";
	}
	/** The place that is laid out for this one: itself, or the one it is an image of by a motion. */
	locate(id) {
		return {
			own: id,
			motion: 0
		};
	}
	/** Whether a connection to this place is built, rather than being an image of one. */
	isBuiltTo(id) {
		return this.side.has(id);
	}
	/** The mirror line where a link meets its own image, or null if it joins two different places. */
	meetsImage(from, to) {
		return this.topology.mirror?.[from] === to ? (cell) => this.lattice.b(cell) === 0 : null;
	}
	/** With an odd number of mirrored paths, the middle one, which lies on the mirror line. */
	linePath() {
		const count = this.topology.paths.length;
		return this.mirrored && count % 2 === 1 ? (count - 1) / 2 : null;
	}
	/** The paths laid out off the mirror line: all of them, or the first half. */
	freePaths() {
		const count = this.topology.paths.length;
		return Array.from({ length: this.mirrored ? Math.floor(count / 2) : count }, (_, i) => i);
	}
	chooseSides() {
		const { places, connections, paths, mirror } = this.topology;
		if (!mirror) {
			for (const { id } of places) this.side.set(id, "all");
			return;
		}
		for (const { id } of places) if (mirror[id] === id) this.side.set(id, "line");
		for (const path of this.freePaths()) for (const id of paths[path].slice(1, -1)) this.side.set(id, "half");
		const onPath = new Set(paths.flat());
		for (const { id } of places) {
			if (this.side.has(id) || onPath.has(id)) continue;
			const beside = connections.flatMap(({ from, to }) => from === id ? [to] : to === id ? [from] : []);
			const withHalf = beside.some((other) => this.side.get(other) === "half");
			const alone = beside.every((other) => this.side.get(other) === "line") && !this.side.has(mirror[id]);
			if (withHalf || alone) this.side.set(id, "half");
		}
	}
	buildCurtainWall() {
		const { building, lattice, walls } = this;
		const differs = (cell, image) => walls.inside[cell] !== walls.inside[image] || walls.curtain[cell] !== walls.curtain[image] || walls.bailey[cell] !== walls.bailey[image];
		for (let cell = 0; cell < lattice.count; cell++) {
			if (this.mirrored && lattice.b(cell) > 0) continue;
			if ((this.mirrored ? [lattice.mirror(cell)] : building.withImages([cell])).some((image) => differs(cell, image))) building.blocked[cell] = 1;
			if (!walls.inside[cell]) continue;
			building.inside[cell] = 1;
			building.curtain[cell] = walls.curtain[cell];
			for (let floor = 1; floor <= walls.curtain[cell]; floor++) building.owner[floor][cell] = -2;
			if (!walls.curtain[cell] && !walls.bailey[cell] && !building.blocked[cell]) this.region.push(cell);
		}
		this.openRiver();
		for (const cell of walls.towers) if (!this.mirrored || lattice.b(cell) <= 0) building.octagons.add(cell);
		for (const pair of walls.leanTos) if (!this.mirrored || pair.every((cell) => lattice.b(cell) <= 0)) building.buildUnder(pair, walls.curtain[lattice.at(-walls.deep, this.hallHalfWidth + 1)] + 1);
	}
	/** Notes where the channel is. Over a river the whole ground floor is open, under the walls too. */
	openRiver() {
		const { building, lattice, request: { channel } } = this;
		if (!channel) return;
		building.lowest = channel.lowest;
		for (let cell = 0; cell < lattice.count; cell++) {
			if (!isInChannel(lattice, cell)) continue;
			building.channel[cell] = 1;
			if (channel.lowest > 1 && building.inside[cell]) building.owner[1][cell] = -4;
		}
	}
	/** Over a gorge the ground floor is open wherever nothing is built across it. */
	openGorge() {
		const { building, lattice, request: { channel } } = this;
		if (channel?.lowest !== 1) return;
		for (let cell = 0; cell < lattice.count; cell++) if (building.channel[cell] && building.isFree(1, cell) && !building.isRoomy(1, cell)) building.owner[1][cell] = -4;
	}
	/** The rows, along a, where the middle of a top room that reaches so far can be: on the far bank, or over the channel. */
	mayBeCrown(a) {
		const { channel } = this.request;
		return !channel || (channel.keepOnBridge ? Math.abs(a) <= 1 : a >= 4);
	}
	/** How high the inner side of the walls stands: up to its wall-walk. */
	get walkFloor() {
		return Math.max(...this.walls.curtain) + 1;
	}
	buildGateHall() {
		const { building, lattice, walls: { deep, hall } } = this;
		const cells = hall.filter((cell) => !this.mirrored || lattice.b(cell) <= 0);
		const floorsHigh = this.floors < 3 || this.request.channel?.lowest === 2 && this.linePath() !== null ? 1 : 2;
		this.gateHall = building.addRoom("gateHall", 1, cells, {
			floorsHigh,
			place: "entrance"
		});
		building.openInside(cells, 1);
		this.placeRooms.set("entrance", this.gateHall);
		this.keepClearRound(cells, 1);
		const height = Math.min(this.floors, Math.max(floorsHigh, this.walkFloor - 1) + 1);
		const gatehouse = {
			a0: -deep,
			a1: -deep + this.hallDeep,
			b0: -this.hallHalfWidth - 1,
			b1: this.hallHalfWidth + 1
		};
		this.buildUpTo(gatehouse, height);
		this.addToCore(gatehouse);
	}
	get hallDeep() {
		const { walls: { deep, hall }, lattice } = this;
		return Math.max(...hall.map(lattice.a)) + deep + 1;
	}
	addToCore({ a0, a1, b0, b1 }) {
		const { lattice, building } = this;
		for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) for (const cell of building.withImages([lattice.at(a, b)])) this.core.add(cell);
	}
	keepClearRound(cells, floor) {
		for (const cell of cells) for (const n of this.lattice.neighbours[cell]) this.keepClear[floor].add(n);
	}
	buildUpTo({ a0, a1, b0, b1 }, floors) {
		const { lattice, building } = this;
		for (const cell of this.region) {
			const [a, b] = [lattice.a(cell), lattice.b(cell)];
			if (a >= a0 && a <= a1 && b >= b0 && b <= b1) building.buildUnder([cell], floors);
		}
	}
	setTopRoom(centre) {
		const { building, lattice } = this;
		const [half, whole] = this.topReach > 1 ? [HALF_LONG_HALL, LONG_HALL] : [HALF_OCTAGON_HALL, OCTAGON_HALL];
		const shape = this.mirrored ? half : whole;
		const cells = this.fit(shape, lattice.a(centre), lattice.b(centre), this.floors, 1);
		if (!cells) throw new DeadEnd("no space for the top room");
		this.topRoom = this.put(shape, cells, centre, "topRoom", this.floors, 1, "top-room");
		this.crown = centre;
		this.keepClearRound(cells, this.floors);
		building.buildUnder(cells, this.floors);
	}
	placeTopRoom() {
		const { back, wide } = this.walls;
		if (this.request.grand.scales > 1) {
			this.setTopRoom(this.pick(this.keepPlaces()));
			return;
		}
		const across = this.mirrored ? 0 : this.between(-Math.floor(wide / 3), Math.floor(wide / 3));
		const [first, last] = [this.topReach - 1, back - 3 - this.topReach - this.ringInset];
		const rows = range$2(this.request.channel ? -1 : first, last).filter((a) => this.mayBeCrown(a));
		if (rows.length === 0) throw new DeadEnd("no space for the keep across the channel");
		this.setTopRoom(this.lattice.at(this.request.channel ? this.pick(rows) : this.between(first, last), across));
	}
	/** Where the middle of an eight-sided keep can be: all of it inside the walls, and clear of the hall and the ground before it. */
	keepPlaces() {
		const { lattice, region, walls: { deep } } = this;
		const reach = nextScale(deep);
		const inside = new Set(region);
		const cells = Array.from({ length: (2 * reach + 1) ** 2 }, (_, i) => [Math.floor(i / (2 * reach + 1)) - reach, i % (2 * reach + 1) - reach]).filter(([a, b]) => isInEightSided(reach, a, b) && (!this.mirrored || b <= 0));
		const places = region.filter((cell) => {
			const [a, b] = [lattice.a(cell), lattice.b(cell)];
			return (!this.mirrored || b === 0) && a - reach > -deep + this.hallDeep && (!this.request.channel || a <= reach - 2) && cells.every(([da, db]) => inside.has(lattice.at(a + da, b + db)));
		});
		if (places.length === 0) throw new DeadEnd("no space for the keep");
		return places;
	}
	/** The castle's own shape again, smaller, as its keep: eight sides, with a turret on each corner. */
	buildScaledKeep() {
		const { building, lattice, floors, walls: { deep } } = this;
		const reach = nextScale(deep);
		const [a, b] = [lattice.a(this.crown), lattice.b(this.crown)];
		for (const cell of this.region) {
			if (!isInEightSided(reach, lattice.a(cell) - a, lattice.b(cell) - b)) continue;
			building.buildUnder([cell], floors);
			this.core.add(cell);
		}
		for (const [da, db] of eightCorners(reach)) {
			const corner = lattice.at(a + da, b + db);
			if (this.mirrored && lattice.b(corner) > 0) continue;
			if (!building.canBeOctagon(corner)) throw new DeadEnd("no space for the keep’s turrets");
			building.addOctagon(corner);
			building.owner[floors + 1][corner] = -2;
		}
		this.scaledKeep = reach;
	}
	/** The keep round the top room, a step down round that, and lower ranges along the curtain wall, with courts between. */
	buildUp() {
		const { lattice, floors, walls: { deep, back, wide }, ringInset: inset } = this;
		const roomsAtTop = this.topology.places.filter(({ kind, floor }) => kind === "destinationRoom" && floor === floors).length;
		const paths = this.topology.paths.length;
		const hasArches = this.request.grand.greatArches > 0;
		const isCrowded = paths >= 5 && !hasArches;
		const area = 26 + (isCrowded ? 18 : 9) * paths + 9 * roomsAtTop;
		const [a, b] = [lattice.a(this.crown), lattice.b(this.crown)];
		const keep = {
			a0: a - 1 - this.topReach,
			a1: a + 1 + this.topReach,
			b0: b - 2,
			b1: b + 2
		};
		const depth = () => hasArches ? 1 : this.between(2, 3);
		const left = depth();
		const sideDepths = [left, this.mirrored ? left : depth()];
		const limits = {
			a0: -deep + this.hallDeep + 2,
			a1: back - 1 - inset,
			b0: -wide + inset + sideDepths[0] + 2,
			b1: wide - inset - sideDepths[1] - 2
		};
		const { channel } = this.request;
		if (channel && !channel.keepOnBridge) limits.a0 = Math.max(limits.a0, 3);
		if (channel?.keepOnBridge) [keep.a0, keep.a1] = [Math.min(keep.a0, -3), Math.max(keep.a1, 3)];
		if (isCrowded) [limits.a0, limits.b0, limits.b1] = [
			limits.a0 + (channel ? 0 : 1),
			1 + inset - wide,
			wide - inset - 1
		];
		const grow = [
			() => {
				keep.a0 = Math.max(keep.a0 - 1, limits.a0);
			},
			() => {
				keep.a1 = Math.min(keep.a1 + 1, limits.a1);
			},
			() => {
				keep.b0 = Math.max(keep.b0 - 1, limits.b0);
				if (this.mirrored) keep.b1 = -keep.b0;
			},
			() => {
				keep.b1 = Math.min(keep.b1 + 1, limits.b1);
				if (this.mirrored) keep.b0 = -keep.b1;
			}
		];
		for (let i = 0; i < 40 && (keep.a1 - keep.a0 + 1) * (keep.b1 - keep.b0 + 1) < area; i++) this.pick(grow)();
		if (this.request.grand.scales > 1) this.buildScaledKeep();
		else this.buildUpTo(keep, floors);
		this.addToCore(keep);
		this.addToCore({
			a0: -deep,
			a1: keep.a0,
			b0: -this.hallHalfWidth,
			b1: this.hallHalfWidth
		});
		const step = this.between(1, 2);
		if (floors >= 4 && this.request.grand.scales < 2) this.buildUpTo({
			a0: Math.max(keep.a0 - step, limits.a0),
			a1: Math.min(keep.a1 + step, limits.a1),
			b0: Math.max(keep.b0 - step, limits.b0),
			b1: Math.min(keep.b1 + step, limits.b1)
		}, floors - 1);
		this.buildRanges(sideDepths);
		if (channel && !channel.keepOnBridge) this.buildGreatBridge(keep);
	}
	/** The great bridge from the gatehouse to a keep on the far bank: several rooms wide, and as many floors high as will do. */
	buildGreatBridge(keep) {
		const { floors, walls: { deep, wide }, request: { channel }, topology: { paths } } = this;
		const lowest = channel.lowest;
		const halfWidth = Math.min(paths.length >= 5 ? 3 : this.between(1, 2), Math.floor(wide / 2));
		const middle = this.mirrored ? 0 : Math.min(keep.b1 - halfWidth, Math.max(keep.b0 + halfWidth, this.between(-3, 3)));
		const height = this.between(Math.min(floors, Math.max(lowest + 1, Math.ceil(floors / 2))), Math.max(lowest + 1, floors - 1));
		this.buildUpTo({
			a0: -deep + this.hallDeep,
			a1: keep.a0,
			b0: middle - halfWidth,
			b1: middle + halfWidth
		}, Math.min(floors, height));
	}
	/** Great towers, halls and arches. */
	placeGrandThings() {
		const { building, lattice, walls, region, request: { grand, rng } } = this;
		placeGrandThings({
			building,
			lattice,
			walls,
			region,
			recipe: grand,
			rng,
			copies: this.copies,
			mayHold: (cells) => cells.every((cell) => this.onSide(cell, this.pathSide)) && building.isApart(cells),
			isKeptClear: (floor, cell) => floor <= this.floors && this.keepClear[floor].has(cell)
		});
	}
	/** How many images there are of anything off the mirror lines, itself included. */
	get copies() {
		return this.mirrored ? 2 : 1;
	}
	/** How far inside the outer wall the inner one stands, if there are two. */
	get ringInset() {
		return this.walls.ringInset;
	}
	/** The lower ranges along the curtain wall: on the left, on the right and behind. */
	buildRanges(sideDepths) {
		const { building, floors, walls: { deep, back, wide, isStraight } } = this;
		const walk = this.walkFloor;
		const rangeHeight = () => this.request.hasFreeWings ? Math.min(floors, walk) : Math.min(floors, Math.max(walk, Math.round(floors * (.35 + .3 * this.request.rng()))));
		const sideHeights = [rangeHeight(), rangeHeight()];
		if (isStraight) {
			this.buildUpTo({
				a0: -deep,
				a1: back,
				b0: -wide,
				b1: -wide + sideDepths[0]
			}, sideHeights[0]);
			this.buildUpTo({
				a0: -deep,
				a1: back,
				b0: wide - sideDepths[1],
				b1: wide
			}, sideHeights[1]);
			this.buildUpTo({
				a0: back - 2,
				a1: back,
				b0: -wide,
				b1: wide
			}, rangeHeight());
			return;
		}
		const heights = [
			sideHeights[0],
			sideHeights[this.mirrored ? 0 : 1],
			rangeHeight()
		];
		for (const cell of this.region) {
			const side = this.sideOf(cell);
			if (side !== null && this.walls.depth[cell] <= this.ringInset + 1 + [...sideDepths, 2][side]) building.buildUnder([cell], heights[side]);
		}
	}
	/** Which range of a wall that is not straight a cell would be in: 0 on the left, 1 on the right, 2 behind, or none before. */
	sideOf(cell) {
		const [a, b] = [this.lattice.a(cell), this.lattice.b(cell)];
		if (a > Math.abs(b)) return 2;
		return a < -Math.abs(b) - 2 ? null : b < 0 ? 0 : 1;
	}
	/** The cells a shape covers at an anchor, or null if it cannot stand there. */
	fit(shape, a, b, floor, floorsHigh, besideHalls = false) {
		const { building, lattice } = this;
		const cells = [];
		for (const [da, db] of shape.cells) {
			const cell = lattice.at(a + da, b + db);
			for (let f = floor; f < floor + floorsHigh; f++) if (f > this.floors || !building.isFree(f, cell) || building.curtain[cell] || !besideHalls && this.keepClear[f].has(cell)) return null;
			cells.push(cell);
		}
		for (const [da, db] of shape.octagons ?? []) if (!building.canBeOctagon(lattice.at(a + da, b + db))) return null;
		return cells;
	}
	put(shape, cells, anchor, kind, floor, floorsHigh, place) {
		const { building, lattice } = this;
		const [a, b] = [lattice.a(anchor), lattice.b(anchor)];
		for (const [da, db] of shape.octagons ?? []) building.addOctagon(lattice.at(a + da, b + db));
		const room = building.addRoom(kind, floor, cells, {
			floorsHigh,
			place
		});
		building.openInside(cells, floor);
		building.buildUnder(cells, floor + floorsHigh - 1);
		this.placeRooms.set(place, room);
		return room;
	}
	/** How many corridors a room needs beside it. */
	corridorsAt(room) {
		const { place, kind } = this.building.rooms[room];
		if (kind === "stairTower" || kind === "straightStair" || place === "entrance" || place === "top-room") return 0;
		if (place === null || this.kindOf(place) === "waypoint") return 1;
		const count = this.topology.connections.filter(({ from, to }) => from === place || to === place).length;
		return this.isLanding(room) ? Math.max(0, count - 2) : count;
	}
	isLanding(room) {
		const { floor, cells } = this.building.rooms[room];
		return this.building.stairwells.some(({ from, to, landings }) => floor > from && floor < to && landings[floor - from] === cells[0]);
	}
	/** Whether these cells can be taken with space left for the corridors that they, and what stands beside them, need. */
	leavesSpace(cells, floor, corridors) {
		const { building, lattice } = this;
		const taken = new Set(building.withImages(cells));
		const spaces = (group) => new Set(group.flatMap((cell) => lattice.neighbours[cell].filter((n) => n >= 0 && building.isFree(floor, n) && !taken.has(n) && !(building.curtain[n] && !building.isWallWalk(floor, n))))).size;
		if (spaces(cells) < corridors) return false;
		return [...new Set(cells.flatMap((cell) => lattice.neighbours[cell].map((n) => n >= 0 ? building.owner[floor][n] : -1)))].every((room) => room < 0 || spaces(building.rooms[room].cells) >= this.corridorsAt(room));
	}
	/** How many other rooms' cells are right beside these. Corridors need the space between. */
	crowding(cells, floor) {
		const owner = this.building.owner[floor];
		let count = 0;
		for (const cell of cells) for (const n of this.lattice.neighbours[cell]) if (n >= 0 && owner[n] >= 0 && !cells.includes(n)) count++;
		return count;
	}
	shapesFor(place) {
		return this.side.get(place) === "line" ? {
			wanted: LINE_SHAPES$1,
			small: SMALL_LINE_SHAPES
		} : {
			wanted: ROOM_SHAPES,
			small: SMALL_SHAPES
		};
	}
	isAnchor(cell, side) {
		return this.onSide(cell, side);
	}
	/** Whether a place's room may have these cells, as far as symmetry goes. */
	mayStand(place, cells) {
		return this.side.get(place) !== "half" || cells.every((cell) => this.onSide(cell, "half"));
	}
	/** Puts a place's room as near as it can to a target, and a short walk from what it is joined to. */
	placeNear(place, target, walks = [], allowed = () => true) {
		const { building, lattice } = this;
		const floor = this.floorOf.get(place);
		const side = this.side.get(place);
		this.enteredAt.delete(place);
		const purpose = this.stops.get(place);
		if (purpose && this.placeStop(place, purpose, this.fromAbove.has(place), target, walks, allowed)) return;
		const { wanted, small } = this.shapesFor(place);
		const corridors = this.topology.connections.filter(({ from, to }) => from === place || to === place).length;
		let best = null;
		for (const shape of this.request.cramped ? small : [
			this.pick(wanted),
			this.pick(wanted),
			...small
		]) {
			const floorsHigh = shape.cells.length >= 4 && floor < this.floors && this.request.rng() < .35 ? 2 : 1;
			for (const anchor of this.region) {
				if (!this.isAnchor(anchor, side)) continue;
				const [a, b] = [lattice.a(anchor), lattice.b(anchor)];
				const cells = this.fit(shape, a, b, floor, floorsHigh);
				if (!cells || !this.mayStand(place, cells)) continue;
				const raised = cells.filter((cell) => !building.isRoomy(floor, cell)).length;
				const walk = walks.reduce((sum, steps) => sum + Math.min(...cells.map((cell) => steps[cell])), 0);
				if (walk === 1e400) continue;
				const score = Math.hypot(a - target[0], b - target[1]) + .7 * walk + 3 * this.crowding(cells, floor) + 2.5 * raised + 1.5 * this.request.rng();
				if (best && score >= best.score) continue;
				if (cells.every(allowed) && this.leavesSpace(cells, floor, corridors)) best = {
					score,
					shape,
					cells,
					anchor,
					floorsHigh
				};
			}
			if (best && best.score < 9 + 6 * walks.length) break;
		}
		if (!best) throw new DeadEnd(`no space for ${place}`);
		this.put(best.shape, best.cells, best.anchor, "destinationRoom", floor, best.floorsHigh, place);
	}
	/** How many walls to the open air a room here would have, wide enough to come in by. What is built later may take one or two of them. */
	openSides(floor, cells) {
		const { building, lattice } = this;
		return cells.reduce((sum, cell) => sum + lattice.neighbours[cell].filter((n) => n >= 0 && !cells.includes(n) && !building.octagons.has(cell) && !building.octagons.has(n) && (!building.inside[n] || building.isFree(floor, n) && !building.isRoomy(floor, n) && !building.isWallWalk(floor, n))).length, 0);
	}
	/**
	* The river before a room on its bank, where a mill's wheel can turn: three cells along the bank and two out, with
	* nothing over them. The room has the floor behind the middle one, two cells deep for the stones and the hoist, and
	* beside it for the hand wheel; and no octagon beside cuts the wall between. The place that costs the least of what
	* was to be built there, and the two cells that are to stay whole squares.
	*/
	openRiverBefore(cells) {
		const { building, lattice } = this;
		const own = new Set(cells);
		let best = null;
		for (const cell of cells) {
			const [a, b] = [lattice.a(cell), lattice.b(cell)];
			const out = 1;
			if (a !== -3 || !own.has(lattice.at(a - out, b)) || ![b - 1, b + 1].some((beside) => own.has(lattice.at(a, beside)))) continue;
			const river = [1, 2].flatMap((far) => [
				-1,
				0,
				1
			].map((aside) => lattice.at(a + out * far, b + aside)));
			const whole = [cell, lattice.at(a + out, b)];
			if (!building.canStayOpen(river) || !whole.every((one) => building.canStaySquare(one))) continue;
			const cost = river.filter((one) => building.isRoomy(2, one)).length;
			if (!best || cost < best.cost) best = {
				river,
				whole,
				cost
			};
		}
		return best;
	}
	/**
	* The same for a stop of a critical route: the largest of the shapes for its purpose that has a place near enough. A
	* chapel in a castle that was asked for no route is only a wish: with no place for a good one, this says so, and it is a room like any other.
	*/
	placeStop(place, purpose, isFromAbove, target, walks, allowed) {
		const { building, lattice } = this;
		const isWish = !this.topology.crew;
		if (isWish && this.wishesLeft <= 0) return false;
		const floor = this.floorOf.get(place);
		const side = this.side.get(place);
		const corridors = this.topology.connections.filter(({ from, to }) => from === place || to === place).length;
		const shapes = STOP_SHAPES[purpose] ?? AMPLE;
		const high = TALL_STOPS.has(purpose) && floor < this.floors ? 2 : 1;
		const feature = FEATURES$1[this.featureOf.get(place)];
		const rises = feature?.high === 1e400 ? [this.floors - floor + 1] : feature?.high === 1 ? [1] : feature ? range$2(2, feature.high).reverse().filter((storeys) => floor + storeys - 1 < this.floors) : [];
		const below = building.rooms[this.placeRooms.get(this.looksDownOn.get(place) ?? "") ?? -1];
		const hall = below && below.floorsHigh > 1 ? new Set(below.cells) : null;
		const isBeside = (cells) => hall !== null && cells.reduce((sum, cell) => sum + lattice.neighbours[cell].filter((n) => hall.has(n)).length, 0) >= 2;
		let best = null;
		const grand = this.request.grand.roomSizes === "grand" ? GRAND_STOP_SHAPES[purpose] : void 0;
		const wanted = this.request.cramped ? grand ? shapes : shapes.slice(Math.floor(shapes.length / 2)) : [...grand ?? [], ...shapes];
		const squares = this.crossings.get(place);
		const crossing = squares ? [rect(...squares), ...squares[0] === squares[1] ? [] : [rect(squares[1], squares[0])]] : [];
		const roomy = squares && this.asides.has(place) ? ROOMY$1.filter(({ cells }) => cells.length >= squares[0] * squares[1] + 1) : [];
		const blocks = [...[...new Set(roomy.map(({ cells }) => cells.length >= 15))].map((isLarge) => roomy.filter(({ cells }) => cells.length >= 15 === isLarge)), crossing];
		const cookedIn = purpose === "great hall" ? this.topology.places.find(({ id, floor: on }) => this.featureOf.get(id) === "great kitchen" && on === floor - 1)?.id : void 0;
		const kitchen = new Set(cookedIn !== void 0 && this.placeRooms.has(cookedIn) ? building.rooms[this.placeRooms.get(cookedIn)].cells : []);
		const over = (cells) => cells.filter((cell) => kitchen.has(cell)).length;
		const isMill = this.featureOf.get(place) === "mill";
		const overWater = (cells) => cells.filter((cell) => building.channel[cell]).length;
		const isOverWater = this.featureOf.get(place) === "hall over water";
		const most = Math.max(...(feature?.shapes ?? wanted).map(({ cells }) => cells.length));
		for (const [group, floorsHigh, least = 0] of [
			...kitchen.size ? OVER_KITCHEN.flatMap((some) => [OVER, 2].map((cells) => [
				some,
				high,
				cells
			])) : [],
			...rises.map((storeys) => [feature.shapes, storeys]),
			...squares ? (high > 1 || this.seenFromAbove.has(place) && floor < this.floors ? [2, 1] : [1]).flatMap((storeys) => blocks.map((block) => [block, storeys])) : [],
			...high > 1 ? [[wanted, high]] : [],
			...isWish ? [] : [[wanted, 1], [LEAST, 1]]
		]) {
			for (const shape of group) {
				const bias = (purpose === "chapel" ? 1.4 : .7) * (most - shape.cells.length);
				for (const anchor of this.region) {
					if (!this.isAnchor(anchor, side)) continue;
					const [a, b] = [lattice.a(anchor), lattice.b(anchor)];
					const near = Math.hypot(a - target[0], b - target[1]);
					if (best && near + bias - 2.5 - (hall ? TO_LOOK_DOWN : 0) - (isOverWater ? WORTH_OF_WATER * shape.cells.length : 0) >= best.score) continue;
					const cells = this.fit(shape, a, b, floor, floorsHigh);
					if (!cells || over(cells) < least || !this.mayStand(place, cells) || blocks.includes(group) && !cells.every((cell) => building.canStaySquare(cell))) continue;
					const raised = cells.filter((cell) => !building.isRoomy(floor, cell)).length;
					const walk = walks.reduce((sum, steps) => sum + Math.min(...cells.map((cell) => steps[cell])), 0);
					if (walk === 1e400) continue;
					const river = isMill ? this.openRiverBefore(cells) : null;
					if (isMill && !river || isOverWater && overWater(cells) < OVER_WATER$1) continue;
					const isByCourt = BY_COURT.has(purpose) && cells.some((cell) => lattice.neighbours[cell].some((n) => n >= 0 && building.isFree(floor, n) && !building.curtain[n] && !building.isRoomy(floor, n)));
					const score = near + bias + .7 * walk + 2 * this.crowding(cells, floor) + 1.2 * raised - (isByCourt ? 2.5 : 0) - (isBeside(cells) ? TO_LOOK_DOWN : 0) + (isFromAbove ? 12 * Math.max(0, 3 - this.openSides(floor, cells)) : 0) - (isOverWater ? WORTH_OF_WATER * overWater(cells) : 0) + (river ? river.river.filter((cell) => building.isRoomy(2, cell)).length : 0) + 1.5 * this.request.rng();
					if (best && score >= best.score) continue;
					if (cells.every(allowed) && this.leavesSpace(cells, floor, corridors)) best = {
						score,
						shape,
						cells,
						anchor,
						floorsHigh
					};
				}
			}
			if (best) break;
		}
		if (!best && isWish) {
			this.wishesLeft--;
			return false;
		}
		if (!best) throw new DeadEnd(`no space for the ${purpose}`);
		if (isMill) {
			const { river, whole } = this.openRiverBefore(best.cells);
			building.keepOpen(river);
			for (const cell of whole) building.addSquare(cell);
		}
		this.put(best.shape, best.cells, best.anchor, "destinationRoom", floor, best.floorsHigh, place);
		if (blocks.some((block) => block.includes(best.shape))) for (const cell of best.cells) building.addSquare(cell);
		if (purpose !== "chapel") return true;
		const { cells, shape } = best;
		const [as, bs] = [cells.map(lattice.a), cells.map(lattice.b)];
		const long = Math.max(...as) - Math.min(...as) > Math.max(...bs) - Math.min(...bs) ? lattice.a : lattice.b;
		const [first, last] = [Math.min(...cells.map(long)), Math.max(...cells.map(long))];
		const ends = [first, last].map((at) => cells.filter((cell) => long(cell) === at));
		const near = (end) => Math.min(...end.flatMap((cell) => walks.map((steps) => steps[cell])), 1e400);
		this.enteredAt.set(place, shape.octagons ? ends[ends[0].length === 1 ? 1 : 0] : near(ends[0]) <= near(ends[1]) ? ends[0] : ends[1]);
		return true;
	}
	layOutLinePath(path) {
		const { building, lattice, floors, topReach, walls: { deep, back } } = this;
		const hallEnd = -deep + this.hallDeep - 1;
		const last = back - 1 - this.ringInset;
		/** The places in line on each floor, with how deep each is, a corridor cell for each stair's door, and spare cells. */
		const rows = (roomDepth) => range$2(1, floors).map((floor) => {
			const items = this.pathPlaces[path][floor].map((id) => ({
				id,
				depth: this.kindOf(id) === "destinationRoom" ? roomDepth() : 1
			}));
			const isDoor = (item) => item !== void 0 && item.id !== null && this.kindOf(item.id) === "waypoint";
			const [needsHead, needsFoot] = [floor > 1, floor < floors];
			if (needsHead && !isDoor(items[0])) items.unshift({
				id: null,
				depth: 1
			});
			if (needsFoot && !(isDoor(items.at(-1)) && (items.length > 1 || !needsHead))) items.push({
				id: null,
				depth: 1
			});
			return items;
		});
		const hallFloors = building.rooms[this.gateHall].floorsHigh;
		const keepPlaces = this.request.grand.scales > 1 ? new Set(this.keepPlaces()) : null;
		const { channel } = this.request;
		/** With a channel most random rows run into it, so more are tried. */
		const tries = channel ? 1500 : 200;
		for (let attempt = 0; attempt < tries; attempt++) {
			const generous = 1 - attempt / tries;
			const items = rows(() => this.request.rng() < generous ? this.between(1, 3) : 1);
			const stairs = [];
			const placed = [];
			const clash = (a) => stairs.some((stair) => Math.abs(stair - a) === 1);
			let at = hallEnd;
			let fits = true;
			for (const [i, row] of items.entries()) {
				const floor = i + 1;
				const isTop = floor === floors;
				const ahead = floor % 2 === 1 ? 1 : -1;
				const length = row.reduce((sum, { depth }) => sum + depth, 0);
				const front = Math.min(floor, isTop ? floor : floor + 1) <= hallFloors || this.ringInset > 0 ? hallEnd + 1 : 1 - deep;
				const spares = range$2(0, Math.round(9 * generous) + 1).filter((spare) => {
					const end = at + ahead * (length + spare + 1 + (isTop ? topReach : 0));
					const reach = isTop ? topReach : 0;
					if (end - reach < front || end + reach > last) return false;
					if (channel && floor < channel.lowest && end >= -2) return false;
					if (!isTop) return !clash(end);
					return stairs.every((stair) => Math.abs(stair - end) > topReach + 1 || (stair - end - topReach) % 2 === 0);
				});
				if (spares.length === 0) {
					fits = false;
					break;
				}
				const spare = this.pick(spares);
				const gapAfter = this.between(floor === 1 ? -1 : 0, isTop ? row.length - 1 : row.length - 2);
				if (gapAfter < 0) at += ahead * spare;
				for (const [j, { id, depth }] of row.entries()) {
					const [near, far] = [at + ahead, at + ahead * depth];
					placed.push({
						id,
						from: Math.min(near, far),
						to: Math.max(near, far),
						floor
					});
					at = far + (j === gapAfter ? ahead * spare : 0);
				}
				at += ahead * (1 + (isTop ? topReach : 0));
				stairs.push(at);
			}
			if (!fits) continue;
			const top = stairs.pop();
			if (keepPlaces ? !keepPlaces.has(lattice.at(top, 0)) : !this.mayBeCrown(top)) continue;
			this.setTopRoom(lattice.at(top, 0));
			stairs.forEach((a, i) => {
				const floor = i + 1;
				const cell = lattice.at(a, 0);
				building.addOctagon(cell);
				const door = lattice.at(a - (floor % 2 === 1 ? 1 : -1), 0);
				this.giveStair(path, floor, this.addStair(floor, "spiral", [cell], cell, door, door));
			});
			for (const { id, from, to, floor } of placed) {
				if (id === null || this.placeRooms.has(id)) continue;
				const isRoom = this.kindOf(id) === "destinationRoom";
				const shape = isRoom ? rect(to - from + 1, 2, -1) : rect(1, 1);
				const anchor = lattice.at(from, 0);
				const cells = this.fit(shape, from, 0, floor, 1, true);
				if (!cells) throw new DeadEnd(`no space for ${id} on the mirror line`);
				this.put(shape, cells, anchor, isRoom ? "destinationRoom" : "corridor", floor, 1, id);
			}
			return;
		}
		throw new DeadEnd("the middle path is too long for the mirror line");
	}
	kindOf(id) {
		return this.kinds.get(id);
	}
	get kinds() {
		return this.kindMap ??= new Map(this.topology.places.map(({ id, kind }) => [id, kind]));
	}
	kindMap;
	/** The places at a path's climb from this floor: the last on it, and the first on the next. */
	climbOf(path, floor) {
		return [this.pathPlaces[path][floor].at(-1), this.descentAt(path, floor)?.upper[0] ?? this.pathPlaces[path][floor + 1][0]];
	}
	/** Where a path climbs from this floor, goes down to it again and climbs back, if it does. */
	descentAt(path, floor) {
		return this.topology.descents?.find((one) => one.path === path && one.floor === floor);
	}
	/** The ways a path goes on each floor besides its main one, from door to door: those of its descents. */
	sideLegs = /* @__PURE__ */ new Map();
	/** Puts down a descent's two other stairs, down and up again, and moves the head of the path's climb to the second. */
	placeDescents(floor) {
		for (const path of this.freePaths()) {
			const descent = this.descentAt(path, floor);
			const first = this.stairsFor.get(`${path}/${floor}`);
			if (!descent || !first) continue;
			const { upper, lower } = descent;
			const down = this.pickStair(floor, floor + 1, first.top);
			const again = this.pickStair(floor, floor, down.bottom);
			this.nameStair([lower[0], upper.at(-1)], down);
			this.nameStair([lower.at(-1), this.pathPlaces[path][floor + 1][0]], again);
			this.stairsFor.set(`${path}/${floor}`, {
				bottom: first.bottom,
				top: again.top
			});
			this.sideLegs.set(`${path}/${floor}/upper`, [{
				start: first.top,
				end: down.top,
				ids: upper,
				next: lower[0]
			}]);
			this.sideLegs.set(`${path}/${floor}/lower`, [{
				start: down.bottom,
				end: again.bottom,
				ids: lower,
				next: this.pathPlaces[path][floor + 1][0]
			}]);
		}
	}
	/** A spiral stair up from a floor, a short walk on one of its two floors from where the path is. */
	pickStair(floor, walkOn, from) {
		const { building, lattice } = this;
		const walk = this.walkFrom(building.rooms[from].cells, walkOn);
		const canTake = (cell) => cell >= 0 && this.onSide(cell, this.pathSide) && !building.curtain[cell] && [floor, floor + 1].every((on) => building.isFree(on, cell) && !this.keepClear[on].has(cell));
		const wanted = 3 + 2 * this.request.rng();
		let best = null;
		for (const cell of this.region) {
			if (!canTake(cell) || !building.canBeOctagon(cell)) continue;
			for (const door of lattice.neighbours[cell]) {
				if (!canTake(door) || walk[door] === 1e400 || walk[door] < 2 || !building.isApart([cell, door])) continue;
				const raised = [cell, door].filter((one) => !building.isRoomy(floor + 1, one)).length;
				const score = Math.abs(walk[door] - wanted) + 3 * raised + 2 * (this.crowding([cell, door], floor) + this.crowding([cell, door], floor + 1)) - (building.octagons.has(cell) ? 1 : 0) + 4 * this.request.rng();
				if (best && score >= best.score) continue;
				if ([floor, floor + 1].every((on) => this.leavesSpace([cell, door], on, 0) && lattice.neighbours[door].some((n) => n !== cell && n >= 0 && building.isFree(on, n) && !building.curtain[n]))) best = {
					score,
					cell,
					door
				};
			}
		}
		if (!best) throw new DeadEnd(`no space for a stair down to floor ${floor}`);
		building.addOctagon(best.cell);
		return this.addStair(floor, "spiral", [best.cell], best.cell, best.door, best.door);
	}
	/** Builds a stair and the corridor cell before each of its doors. `giveStair` says whose it is. */
	addStair(floor, kind, cells, arrives, foot, head) {
		const { building } = this;
		const room = building.addRoom(kind === "spiral" ? "stairTower" : "straightStair", floor, cells, { floorsHigh: 2 });
		building.buildUnder(cells, floor + 1);
		building.addStair({
			kind,
			room,
			floor,
			cell: arrives
		});
		if (kind === "straight") building.open(floor, cells[0], cells[1]);
		const door = (cell, on) => {
			building.buildUnder([cell], on);
			return building.addRoom("corridor", on, [cell]);
		};
		const site = {
			room,
			bottom: door(foot, floor),
			top: door(head, floor + 1),
			at: foot
		};
		building.open(floor, foot, cells[0]);
		building.open(floor + 1, arrives, head);
		return site;
	}
	/**
	* Makes a stair a path's climb from this floor. A waypoint is the foot or head of a stair, so if there is one at
	* either end of the climb, the cell before that door is it.
	*/
	giveStair(path, floor, site) {
		this.nameStair(this.climbOf(path, floor), site);
		this.stairsFor.set(`${path}/${floor}`, {
			bottom: site.bottom,
			top: site.top
		});
	}
	nameStair([from, to], { room, bottom, top }) {
		const { building } = this;
		const connection = {
			from,
			to
		};
		building.nameRoom(room, {
			place: null,
			connection
		});
		for (const [door, place] of [[bottom, from], [top, to]]) if (this.kindOf(place) === "waypoint" && !this.placeRooms.has(place)) {
			building.nameRoom(door, {
				place,
				connection: null
			});
			this.placeRooms.set(place, door);
		} else building.nameRoom(door, {
			place: null,
			connection
		});
	}
	/** Chooses the stairs up from a floor, one for each path off the mirror line. */
	chooseStairs(floor) {
		const { building, lattice } = this;
		const side = this.pathSide;
		const free = (cell, floors) => this.onSide(cell, side) && !building.curtain[cell] && floors.every((floor) => building.isFree(floor, cell) && !this.keepClear[floor].has(cell));
		/** The most junctions and waypoints that any path has to fit in on a floor. */
		const most = (floor) => Math.max(...this.freePaths().map((path) => this.pathPlaces[path][floor].length));
		const [mostHere, mostAtTop] = [most(floor), most(this.floors)];
		this.placeStairwells(floor);
		{
			const sites = /* @__PURE__ */ new Map();
			for (const path of this.shuffled(this.freePaths().filter((one) => !this.stairsFor.has(`${one}/${floor}`)))) {
				const start = building.rooms[floor === 1 ? this.gateHall : this.stairsFor.get(`${path}/${floor - 1}`).top].cells[0];
				const walkUp = this.walkFrom(floor === 1 ? building.rooms[this.gateHall].cells : [start], floor);
				const walkOn = floor + 1 === this.floors ? this.walkFrom(building.rooms[this.topRoom].cells, this.floors) : null;
				const others = building.withImages([...[...sites.values()].map((site) => site.at), ...building.stairwells.flatMap(({ cells, from, to }) => from <= floor && to > floor ? [cells[4]] : [])]);
				const crew = this.crewOn(path, floor);
				const wanted = crew && floor > crew.from && floor < crew.to ? 2 + this.pathPlaces[path][floor].filter((id) => this.stops.has(id)).reduce((sum, id) => sum + (this.crossings.has(id) ? 2 : 4), 0) + this.request.rng() * 2 : Math.max(5 + this.request.rng() * 8, 1.5 * mostHere);
				const straight = this.request.rng() < .25;
				let best = null;
				const consider = (cells, arrives, foot, head, kind) => {
					const [up, on] = [walkUp[foot], walkOn ? walkOn[head] : 0];
					if (up === 1e400 || on === 1e400 || up <= mostHere || on <= (walkOn ? mostAtTop : -1)) return;
					const detour = Math.max(0, up - this.straightWalk(floor, start, foot)) + (walkOn ? Math.max(0, on - this.apart(this.crown, head)) : 0);
					const huddle = [...others, ...building.withImages([foot]).slice(1)].reduce((sum, other) => sum + Math.max(0, 5 - this.apart(other, foot)), 0);
					const all = [
						...cells,
						foot,
						head
					];
					if (!building.isApart([...new Set(all)])) return;
					const luck = 4 * this.request.rng();
					if (best && .6 * Math.abs(up - wanted) + 1.2 * detour + 1.5 * huddle + luck - 5.01 > best.score) return;
					const sector = [...floor === 1 ? [this.gateMiddle()] : [], ...walkOn ? [this.crown] : []].reduce((sum, middle) => sum + others.reduce((worst, other) => Math.max(worst, .4 - this.turnBetween(middle, other, foot)), 0), 0);
					const raised = all.filter((cell) => !building.isRoomy(floor + 1, cell)).length;
					const exposed = lattice.neighbours[cells[0]].filter((n) => n < 0 || building.height[n] < floor + 1).length;
					const score = .6 * Math.abs(up - wanted) + 1.2 * detour + 1.5 * huddle + 15 * sector + 6 * raised - (kind === "spiral" ? 1.5 * Math.min(exposed, 2) + (building.octagons.has(cells[0]) ? 2 : 0) : 0) + 2 * (this.crowding(cells, floor) + this.crowding(cells, floor + 1) + this.crowding([foot], floor) + this.crowding([head], floor + 1)) + luck;
					if (best && score >= best.score) return;
					const takes = (on, door) => this.leavesSpace([...cells, door], on, 0) && lattice.neighbours[door].some((n) => !cells.includes(n) && building.isFree(on, n) && !building.curtain[n]);
					if (!takes(floor, foot) || !takes(floor + 1, head)) return;
					best = {
						score,
						add: () => {
							if (kind === "spiral") building.addOctagon(cells[0]);
							else for (const cell of cells) building.addSquare(cell);
							return this.addStair(floor, kind, cells, arrives, foot, head);
						}
					};
				};
				for (const kind of straight ? ["straight", "spiral"] : ["spiral"]) {
					for (const cell of this.region) {
						if (!free(cell, [floor, floor + 1])) continue;
						if (kind === "spiral" && !building.canBeOctagon(cell)) continue;
						for (const [da, db] of DIRECTIONS) {
							const step = (n) => lattice.at(lattice.a(cell) + n * da, lattice.b(cell) + n * db);
							if (kind === "spiral") {
								if (free(step(1), [floor, floor + 1])) consider([cell], cell, step(1), step(1), kind);
							} else if (free(step(1), [floor, floor + 1]) && free(step(-1), [floor]) && free(step(2), [floor + 1]) && building.canStaySquare(cell) && building.canStaySquare(step(1))) consider([cell, step(1)], step(1), step(-1), step(2), kind);
						}
					}
					if (best) break;
				}
				if (!best) throw new DeadEnd(`no space for a stair up from floor ${floor}`);
				sites.set(path, best.add());
			}
			this.dealStairs(floor, sites);
		}
		this.placeDescents(floor);
	}
	/** Puts down the open stairwells that start on this floor. Each is all of its path's stairs up to its highest landing. */
	placeStairwells(floor) {
		for (const climb of this.topology.stairwells ?? []) if (climb.from === floor) this.placeStairwell(climb);
	}
	placeStairwell({ path, from, to }) {
		const { building, lattice } = this;
		const floors = range$2(from, to);
		const isMagic = this.request.grand.magic >= 2;
		const start = building.rooms[from === 1 ? this.gateHall : this.stairsFor.get(`${path}/${from - 1}`).top].cells;
		const walkUp = this.walkFrom(start, from);
		const walkOn = to === this.floors ? this.walkFrom(building.rooms[this.topRoom].cells, to) : null;
		const canTake = (cell) => cell >= 0 && this.onSide(cell, this.pathSide) && !building.curtain[cell] && this.walls.bailey[cell] === 0 && building.spanFrom[cell] === 0 && building.canStaySquare(cell) && floors.every((on) => building.isFree(on, cell) && !this.keepClear[on].has(cell));
		/** The free cell outside the block that a landing is best left by, and how far it is to there. */
		const wayTo = (landing, block, steps, on) => {
			const out = lattice.neighbours[landing].filter((n) => n >= 0 && !block.includes(n) && this.usable(on, this.pathSide)(n));
			return out.length === 0 ? 1e400 : steps ? Math.min(...out.map((n) => steps[n])) : 0;
		};
		let best = null;
		for (const middle of this.region) {
			if (!canTake(middle)) continue;
			const ring = STAIRWELL_RING.map(([a, b]) => lattice.at(lattice.a(middle) + a, lattice.b(middle) + b));
			if (!ring.every(canTake) || !building.isApart([middle, ...ring])) continue;
			const block = [middle, ...ring];
			const built = block.reduce((sum, cell) => sum + Math.min(to, building.height[cell]), 0) / (9 * to);
			for (const first of [
				0,
				2,
				4,
				6
			]) {
				const landingOn = (on) => ring[(first + 4 * (on - from)) % 8];
				const ways = floors.map((on) => wayTo(landingOn(on), block, on === from ? walkUp : on === to ? walkOn : null, on));
				if (ways.some((steps) => steps === 1e400) || ways[0] <= this.pathPlaces[path][from].length) continue;
				if (walkOn && ways.at(-1) <= this.pathPlaces[path][to].length) continue;
				const apart = building.stairwells.reduce((sum, { cells }) => sum + Math.max(0, 7 - this.apart(cells[4], middle)), 0);
				const score = .5 * Math.abs(ways[0] - 6) + (walkOn ? .3 * ways.at(-1) : 0) + apart + (isMagic ? 9 * built : 4 * (1 - built)) + 4 * this.request.rng();
				if (!best || score < best.score) best = {
					score,
					ring,
					middle,
					first,
					turn: 1,
					isOpen: isMagic && built < .25
				};
			}
		}
		if (!best) throw new DeadEnd("no space for an open stairwell");
		const { ring, middle, first, isOpen } = best;
		const turn = this.request.rng() < .5 ? 1 : -1;
		const block = [
			ring[0],
			ring[1],
			ring[2],
			ring[7],
			middle,
			ring[3],
			ring[6],
			ring[5],
			ring[4]
		];
		for (const cell of block) building.addSquare(cell);
		if (!isOpen) building.buildUnder(block, to);
		const landings = floors.map((on) => ring[(first + 4 * (on - from)) % 8]);
		const doors = floors.map((on, i) => building.addRoom(isOpen && on > 1 ? "bridge" : "corridor", on, [landings[i]]));
		const rooms = floors.map((on, i) => building.addRoom("stairwell", on, block.filter((cell) => cell !== landings[i])));
		floors.forEach((on, i) => {
			const place = i === 0 ? this.pathPlaces[path][on].at(-1) : this.pathPlaces[path][on][0];
			const climb = i === floors.length - 1 ? null : {
				from: this.climbOf(path, on)[0],
				to: this.climbOf(path, on)[1]
			};
			const before = i === 0 ? null : {
				from: this.climbOf(path, on - 1)[0],
				to: this.climbOf(path, on - 1)[1]
			};
			building.nameRoom(rooms[i], {
				place: null,
				connection: climb ?? before
			});
			if ((i > 0 && climb !== null || this.kindOf(place) === "waypoint") && !this.placeRooms.has(place)) {
				building.nameRoom(doors[i], {
					place,
					connection: null
				});
				this.placeRooms.set(place, doors[i]);
			} else building.nameRoom(doors[i], {
				place: null,
				connection: climb ?? before
			});
			if (climb === null) return;
			const at = ring.indexOf(landings[i]);
			building.addStair({
				kind: "flight",
				room: rooms[i],
				floor: on,
				cell: landings[i],
				arrives: landings[i + 1],
				over: [
					1,
					2,
					3
				].map((step) => ring[(at + turn * step + 8) % 8])
			});
			this.stairsFor.set(`${path}/${on}`, {
				bottom: doors[i],
				top: doors[i + 1]
			});
		});
		building.addStairwell({
			cells: block,
			from,
			to,
			landings,
			rooms,
			isMagic: isOpen
		});
	}
	/**
	* Gives the stairs up from a floor to the paths. All the paths leave the gate hall, and all reach the top room, so
	* on those floors they must stand round it in their own order, or a link between two would shut another in. On other
	* floors any order will do, and the least tangled of a few is taken.
	*/
	dealStairs(floor, sites) {
		const { lattice } = this;
		const paths = [...sites.keys()].sort((x, y) => x - y);
		if (paths.length === 0 && this.topology.stairwells) return;
		const stairs = paths.map((path) => sites.get(path));
		const ringRound = (a, b) => {
			const turn = ({ at }) => Exact.atan2(lattice.b(at) - b, lattice.a(at) - a);
			return stairs.slice().sort((x, y) => turn(x) - turn(y));
		};
		let orders;
		if (floor === 1) orders = [ringRound(-this.walls.deep, 0)];
		else if (floor < this.floors - 1) orders = Array.from({ length: 40 }, () => this.shuffled(stairs.slice()));
		else if (this.mirrored) {
			const ring = ringRound(lattice.a(this.crown), 0);
			orders = [(this.linePath() === null ? this.request.rng() < .5 : floor % 2 === 0) ? ring : ring.reverse()];
		} else {
			const ring = ringRound(lattice.a(this.crown), lattice.b(this.crown));
			orders = ring.flatMap((_, i) => {
				const turned = [...ring.slice(i), ...ring.slice(0, i)];
				return [turned, turned.slice().reverse()];
			});
		}
		const { order } = orders.map((order) => ({
			order,
			score: floor === 1 ? 0 : this.tangle(floor, paths, order) + 4 * this.request.rng()
		})).reduce((least, one) => one.score < least.score ? one : least);
		if (floor > 1 && floor < this.floors - 1) this.untangle(floor, paths, order);
		paths.forEach((path, i) => this.giveStair(path, floor, order[i]));
	}
	/** Swaps pairs of stairs for as long as that makes a floor's corridors less awkward. */
	untangle(floor, paths, order) {
		let score = this.tangle(floor, paths, order);
		for (let improved = true; improved;) {
			improved = false;
			for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
				[order[i], order[j]] = [order[j], order[i]];
				const swapped = this.tangle(floor, paths, order);
				if (swapped < score) [score, improved] = [swapped, true];
				else [order[i], order[j]] = [order[j], order[i]];
			}
		}
	}
	/** How awkward a floor's corridors would be: how many cross as straight lines, and how far apart linked paths are. */
	tangle(floor, paths, order) {
		const { lattice } = this;
		const lines = paths.map((path, i) => [this.building.rooms[this.stairsFor.get(`${path}/${floor - 1}`).top].cells[0], order[i].at]);
		const turn = (p, q, r) => Math.sign((lattice.a(q) - lattice.a(p)) * (lattice.b(r) - lattice.b(p)) - (lattice.b(q) - lattice.b(p)) * (lattice.a(r) - lattice.a(p)));
		let sum = 0;
		lines.forEach(([p, q], i) => {
			for (const [r, s] of lines.slice(i + 1)) if (turn(p, q, r) !== turn(p, q, s) && turn(r, s, p) !== turn(r, s, q)) sum += 6;
			const crew = this.crewOn(paths[i], floor);
			if (crew && floor > crew.from) sum += this.apart(p, q);
			if (i + 1 < lines.length && this.linked.has(`${paths[i]}/${floor}`)) sum += Math.min(...lines[i].flatMap((one) => lines[i + 1].map((other) => this.apart(one, other))));
		});
		return sum;
	}
	/** The gaps between neighbouring paths, as `path/floor`, that a link or a room joins across. */
	linked = /* @__PURE__ */ new Set();
	findLinks() {
		const { connections, paths } = this.topology;
		const pathOf = new Map(paths.flatMap((path, i) => path.slice(1, -1).map((id) => [id, i])));
		const beside = /* @__PURE__ */ new Map();
		for (const { from, to } of connections) {
			const ends = [pathOf.get(from), pathOf.get(to)];
			if (ends[0] !== void 0 && ends[1] !== void 0 && ends[0] !== ends[1]) this.linked.add(`${Math.min(ends[0], ends[1])}/${this.floorOf.get(from)}`);
			for (const [id, end] of [[from, ends[1]], [to, ends[0]]]) if (!pathOf.has(id) && end !== void 0) beside.set(id, [...beside.get(id) ?? [], end]);
		}
		for (const [id, ends] of beside) if (ends.length > 1 && id !== "entrance" && id !== "top-room") this.linked.add(`${Math.min(...ends)}/${this.floorOf.get(id)}`);
	}
	/** How many steps apart two cells are. */
	apart(one, other) {
		return Math.abs(this.lattice.a(one) - this.lattice.a(other)) + Math.abs(this.lattice.b(one) - this.lattice.b(other));
	}
	/** How far a stair's foot is from where its path comes onto the floor, as the crow flies. */
	straightWalk(_floor, start, foot) {
		return this.apart(start, foot);
	}
	gateMiddle() {
		return this.lattice.at(-this.walls.deep, 0);
	}
	/** The angle between two cells as seen from a third, from 0 to π. */
	turnBetween(from, one, other) {
		const { lattice } = this;
		const angle = (cell) => Exact.atan2(lattice.b(cell) - lattice.b(from), lattice.a(cell) - lattice.a(from));
		const turn = Math.abs(angle(one) - angle(other));
		return Math.min(turn, 2 * Math.PI - turn);
	}
	/** How many steps it is to each cell of a floor over free cells. */
	walkFrom(cells, floor) {
		const steps = new Float64Array(this.lattice.count).fill(1e400);
		const queue = [...cells];
		for (const cell of cells) steps[cell] = 0;
		const usable = this.usable(floor, "all");
		for (const cell of queue) for (const n of this.lattice.neighbours[cell]) {
			if (n < 0 || steps[n] < 1e400 || !usable(n)) continue;
			steps[n] = steps[cell] + 1;
			queue.push(n);
		}
		return steps;
	}
	shuffled(items) {
		for (let i = items.length - 1; i > 0; i--) {
			const j = this.below(i + 1);
			[items[i], items[j]] = [items[j], items[i]];
		}
		return items;
	}
	middleOf(room) {
		const { cells } = this.building.rooms[room];
		const mean = (of) => cells.reduce((sum, cell) => sum + of(cell), 0) / cells.length;
		return [mean(this.lattice.a), mean(this.lattice.b)];
	}
	/**
	* Lays out this floor and those above it: the stairs up from it, then its rooms and corridors, then the next floor.
	* If the floors above cannot be finished, this one is laid out again.
	*/
	layOutFrom(floor) {
		if (floor > this.floors) return;
		this.retry(STEP_ATTEMPTS, () => {
			if (this.stepsLeft-- <= 0) throw new DeadEnd("too many steps back");
			if (this.topology.stairwells || this.request.grand.scales > 1) this.request.effort.left -= 40;
			if (floor < this.floors) this.chooseStairs(floor);
			this.layOutFloor(floor);
			this.layOutFrom(floor + 1);
		});
	}
	/** Rooms and corridors for one floor. */
	layOutFloor(floor) {
		this.retry(FLOOR_ATTEMPTS, () => {
			const stretches = this.findStretches(floor);
			if (!this.canLink(floor, stretches)) throw new DeadEnd(`linked corridors of floor ${floor} are shut off from each other`);
			this.retry(HANGING_ATTEMPTS, () => this.hangOnPaths(floor, stretches.map((stretch) => ({
				...stretch,
				at: stretch.at.slice()
			}))));
		});
	}
	/** The level connections of a floor that are no step of a path: links between paths, and ways to rooms beside them. */
	hungOn(floor) {
		const { connections, paths } = this.topology;
		this.pathSteps ??= new Set(paths.flatMap((path) => path.slice(1).map((to, i) => `${path[i]} ${to}`)));
		return connections.filter(({ from, to, kind }) => kind === "level" && this.floorOf.get(from) === floor && !this.pathSteps.has(`${from} ${to}`));
	}
	pathSteps;
	/** Whether the corridors that links are to join can still be reached from each other: a quick look before trying. */
	canLink(floor, stretches) {
		const cellsOf = (id) => {
			const { own, motion } = this.locate(id);
			const cells = stretches.find(({ ids }) => ids.includes(own))?.cells ?? this.building.rooms[this.placeRooms.get(own) ?? -1]?.cells;
			return motion === 0 ? cells : cells?.map((cell) => this.building.image(motion, cell));
		};
		return this.hungOn(floor).every(({ from, to }) => {
			const [ones, others] = [cellsOf(from), cellsOf(to)];
			if (!ones || !others || ones === others) return true;
			const steps = this.walkFrom(ones, floor);
			return others.some((cell) => steps[cell] === 0 || this.lattice.neighbours[cell].some((n) => n >= 0 && steps[n] < 1e400));
		});
	}
	/** Does something, and if it reaches a dead end, undoes it and tries other choices, a few times. */
	retry(attempts, act) {
		const undo = this.building.remember();
		const [placed, stairs] = [new Map(this.placeRooms), new Map(this.stairsFor)];
		for (let attempt = 1;; attempt++) try {
			act();
			return;
		} catch (error) {
			if (!(error instanceof DeadEnd) || attempt === attempts) throw error;
			undo();
			this.placeRooms.clear();
			this.stairsFor.clear();
			for (const [id, room] of placed) this.placeRooms.set(id, room);
			for (const [key, ends] of stairs) this.stairsFor.set(key, ends);
		}
	}
	/** Hangs links and rooms on a floor's corridors, then divides the corridors at the junctions this needed. */
	hangOnPaths(floor, stretches) {
		const junctions = /* @__PURE__ */ new Map();
		for (const stretch of stretches) stretch.ids.forEach((id, index) => junctions.set(id, {
			stretch,
			index
		}));
		/** The cells a place could still be: its room's, or those of its corridor between the junctions already chosen. */
		const ownCandidates = (id) => {
			const room = this.placeRooms.get(id);
			if (room !== void 0) return this.enteredAt.get(id) ?? this.building.rooms[room].cells;
			const { stretch: { cells, at }, index } = junctions.get(id);
			const chosen = at[index];
			if (chosen !== null) return [cells[chosen]];
			let [first, last] = [index, cells.length - at.length + index];
			at.forEach((position, i) => {
				if (position === null) return;
				if (i < index) first = Math.max(first, position + index - i);
				else last = Math.min(last, position + index - i);
			});
			return cells.slice(first, last + 1);
		};
		/** The cells of the one that is laid out, or their images. */
		const moved = (id, cellsOf) => {
			const { own, motion } = this.locate(id);
			return motion === 0 ? cellsOf(own) : cellsOf(own).map((cell) => this.building.image(motion, cell));
		};
		const candidates = (id) => moved(id, ownCandidates);
		/** How many ways a junction is still to have, and the chosen junctions that keep cells beside them for theirs. */
		const owed = /* @__PURE__ */ new Map();
		const keeps = /* @__PURE__ */ new Map();
		const settle = (id, cell) => {
			const { own } = this.locate(id);
			const junction = junctions.get(own);
			const images = building.withImages([cell]);
			if (junction) junction.stretch.at[junction.index] = junction.stretch.cells.findIndex((one) => images.includes(one));
			owed.set(own, owed.get(own) - 1);
			for (const image of images) if (owed.get(own) > 0) keeps.set(image, own);
			else keeps.delete(image);
		};
		const { building, lattice: { neighbours } } = this;
		const freeBeside = (cell) => neighbours[cell].filter((n) => n >= 0 && this.usable(floor, "all")(n)).length;
		/**
		* Whether the junctions of a corridor can all still have cells, in order, with a free cell beside each for every
		* way it is to have. One of them may be tried at a position.
		*/
		const leavesPlaces = ({ ids, cells, at }, tried = -1, position = -1) => {
			let next = 0;
			return ids.every((id, i) => {
				const chosen = i === tried ? position : at[i];
				if (chosen !== null) {
					if (chosen < next) return false;
					next = chosen + 1;
					return true;
				}
				while (next < cells.length && freeBeside(cells[next]) < (owed.get(id) ?? 0)) next++;
				return next++ < cells.length;
			});
		};
		/** The candidates with a free cell beside them for every way still to come, that leave the others theirs. */
		const ownRoomy = (id) => {
			const cells = ownCandidates(id);
			if (building.owner[floor][cells[0]] !== -3) return cells;
			const { stretch, index } = junctions.get(id);
			const fit = cells.filter((cell) => freeBeside(cell) >= owed.get(id) && leavesPlaces(stretch, index, stretch.cells.indexOf(cell)));
			return fit.length > 0 ? fit : cells;
		};
		const roomy = (id) => moved(id, ownRoomy);
		const isKept = (cell, ...by) => neighbours[cell].some((n) => keeps.has(n) && !by.some((id) => this.locate(id).own === keeps.get(n)));
		const { places } = this.topology;
		const hung = this.hungOn(floor);
		const roomsBeside = places.filter(({ id, floor: on }) => on === floor && this.side.has(id) && !this.placeRooms.has(id) && !junctions.has(id));
		const beside = new Set(roomsBeside.map(({ id }) => id));
		for (const id of hung.flatMap(({ from, to }) => this.meetsImage(from, to) && this.locate(to).motion > 0 ? [from] : [from, this.locate(to).own])) owed.set(id, (owed.get(id) ?? 0) + 1);
		if (!stretches.every((stretch) => leavesPlaces(stretch))) throw new DeadEnd("a corridor is too shut in for its junctions");
		const join = (from, to, isEnd = null) => {
			const [ones, others] = [roomy(from), isEnd ? null : roomy(to)];
			const usable = this.usable(floor, this.pathSide);
			const onLine = this.usable(floor, "all");
			const allowed = (cell) => (usable(cell) || isEnd !== null && isEnd(cell) && onLine(cell)) && !isKept(cell, from, to);
			const [cells] = this.corridors(floor, [{
				from: ones,
				to: others,
				allowed,
				isEnd: isEnd ?? void 0
			}]);
			const [first, last] = this.endsOf(ones, others, cells);
			settle(from, first);
			if (last !== null) settle(to, last);
			const stretch = junctions.get(from)?.stretch;
			if (stretch && last !== null && stretch === junctions.get(this.locate(to).own)?.stretch && !leavesPlaces(stretch)) throw new DeadEnd("a link’s two ends are out of order");
			this.buildCorridor(floor, first, cells, last, {
				from,
				to
			});
		};
		const link = (from, to) => {
			const isEnd = this.meetsImage(from, to);
			if (isEnd) join(this.side.get(from) === "half" ? from : to, this.side.get(from) === "half" ? to : from, isEnd);
			else if (this.isBuiltTo(from) && this.isBuiltTo(to)) join(from, to);
		};
		const hangRoom = (id) => {
			const ways = hung.filter(({ from, to }) => from === id && this.isBuiltTo(to) || to === id && this.isBuiltTo(from));
			const targets = ways.map(({ from, to }) => this.pick(candidates(from === id ? to : from)));
			const aim = (axis) => targets.reduce((sum, cell) => sum + axis(cell), 0) / targets.length + (this.request.rng() - .5) * 5;
			this.placeNear(id, [aim(this.lattice.a), this.side.get(id) === "line" ? 0 : aim(this.lattice.b)], ways.map(({ from, to }) => this.walkFrom(roomy(from === id ? to : from), floor)), (cell) => !isKept(cell, ...ways.flatMap(({ from, to }) => [from, to])));
			for (const { from, to } of ways) join(from, to);
		};
		const jobs = [...hung.filter(({ from, to }) => !beside.has(from) && !beside.has(to)).map(({ from, to }) => ({
			turn: this.request.rng(),
			act: () => link(from, to)
		})), ...roomsBeside.map(({ id }) => {
			const joins = hung.filter(({ from, to }) => from === id || to === id).length > 1;
			return {
				turn: this.request.rng() + (joins ? .3 : .8),
				act: () => hangRoom(id)
			};
		})];
		for (const { act } of jobs.sort((x, y) => x.turn - y.turn)) act();
		for (const stretch of stretches) this.divide(floor, stretch, candidates);
	}
	/** Places the rooms on each path, then finds its corridors from one to the next, across this floor. */
	findStretches(floor) {
		const { building, topology: { paths } } = this;
		const stretches = [];
		const nets = [];
		const line = this.linePath();
		const [besideLine, onLine] = [this.usable(floor, this.pathSide), this.usable(floor, "line")];
		for (const path of [...this.freePaths(), ...line === null ? [] : [line]]) {
			const start = floor === 1 ? this.gateHall : this.stairsFor.get(`${path}/${floor - 1}`).top;
			const end = floor === this.floors ? this.topRoom : this.stairsFor.get(`${path}/${floor}`).bottom;
			const [here, there] = [this.middleOf(start), this.middleOf(end)];
			const ids = this.pathPlaces[path][floor];
			ids.forEach((id, i) => {
				if (this.placeRooms.has(id) || this.kindOf(id) !== "destinationRoom") return;
				const crew = this.stops.has(id) ? this.crewOn(path, floor) : void 0;
				const along = crew ? this.alongFor(crew, floor, i, ids.length) : (i + 1) / (ids.length + 1);
				const aim = (axis) => here[axis] + (there[axis] - here[axis]) * along + (this.request.rng() - .5) * (crew ? 2 : 6);
				const own = [aim(0), aim(1)];
				const beside = this.crossings.has(id) ? this.besideOn(id, path, floor) : null;
				this.placeNear(id, beside ? [own[0] + (beside[0] - own[0]) * LEANS$1, own[1] + (beside[1] - own[1]) * LEANS$1] : own);
			});
			let from = start;
			let waiting = [];
			const reach = (to, next) => {
				if (from !== to) {
					stretches.push({
						from,
						to,
						ids: waiting,
						next,
						path: paths[path],
						cells: [],
						at: waiting.map(() => null)
					});
					nets.push({
						from: building.rooms[from].cells,
						to: building.rooms[to].cells,
						ownCells: waiting.length > 0,
						allowed: path === line ? onLine : besideLine,
						...floor > 1 && [...waiting, next].some((id) => this.overAir.has(id)) ? { over: (cell) => !building.isBuilt(floor, cell) && !building.isBuilt(floor - 1, cell) && !building.curtain[cell] } : {}
					});
				}
				[from, waiting] = [to, []];
			};
			for (const id of ids) {
				const room = this.placeRooms.get(id);
				if (room === void 0) waiting.push(id);
				else reach(room, id);
			}
			reach(end, floor === this.floors ? "top-room" : this.climbOf(path, floor)[1]);
			const descents = [...this.descentAt(path, floor - 1) ? this.sideLegs.get(`${path}/${floor - 1}/upper`) : [], ...floor < this.floors && this.descentAt(path, floor) ? this.sideLegs.get(`${path}/${floor}/lower`) : []];
			for (const leg of descents) {
				[from, waiting] = [leg.start, []];
				for (const id of leg.ids) {
					const room = this.placeRooms.get(id);
					if (room === void 0) waiting.push(id);
					else reach(room, id);
				}
				reach(leg.end, leg.next);
			}
		}
		this.corridors(floor, nets).forEach((cells, i) => {
			const stretch = stretches[i];
			if (cells.length < stretch.ids.length) throw new DeadEnd("a corridor is too short for its junctions");
			stretch.cells = cells;
			for (const cell of cells) building.mark(floor, cell, -3);
		});
		return stretches;
	}
	/** For a crossing on a path: about where, on this floor, the path is that has a door to it from beside. */
	besideOn(id, path, floor) {
		const { paths, connections } = this.topology;
		const door = connections.flatMap(({ from, to }) => from === id ? [to] : to === id ? [from] : []).find((one) => !paths[path].includes(one));
		const other = paths.findIndex((one, i) => i !== path && door !== void 0 && one.includes(door));
		if (other < 0) return null;
		const start = this.middleOf(floor === 1 ? this.gateHall : this.stairsFor.get(`${other}/${floor - 1}`).top);
		const end = this.middleOf(floor === this.floors ? this.topRoom : this.stairsFor.get(`${other}/${floor}`).bottom);
		return [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
	}
	/** The floors that one of the crew walks on a path, if it has this one among them. */
	crewOn(path, floor) {
		return this.topology.crew?.find((own) => own.path === path && floor >= own.from && floor <= own.to);
	}
	/** How far along its floor a stop stands: by the stair that its neighbours on the way are up or down, so that the way is short. */
	alongFor({ from, to }, floor, i, count) {
		const share = (i + 1) / (count + 1);
		const spread = count > 1 ? .8 : .4;
		return floor === from && floor < to ? 1 - spread * (1 - share) : floor === to && floor > from ? spread * share : share;
	}
	/** Cells a corridor may take. On the curtain wall only its wall-walk can be used. */
	usable(floor, side) {
		const { building } = this;
		return (cell) => this.onSide(cell, side) && building.isFree(floor, cell) && this.walls.bailey[cell] === 0 && (!building.curtain[cell] || building.isWallWalk(floor, cell) && (this.ringInset === 0 || this.walls.depth[cell] > 1));
	}
	corridors(floor, nets) {
		const { building, lattice } = this;
		const cost = (cell) => building.isBuilt(floor, cell) || building.curtain[cell] ? 1 : building.isBuilt(floor - 1, cell) ? 1.6 : building.channel[cell] ? NARROW_CROSSING : 2.2;
		const found = findCorridors(lattice, nets, cost, this.request.effort, this.request.rng, building.orbits);
		if (!found) throw new DeadEnd(`the corridors of floor ${floor} do not fit`);
		return found;
	}
	/** The cells a corridor joins: one of each group, beside its ends, or beside each other if it has no cells. */
	endsOf(ones, others, cells) {
		const { neighbours } = this.lattice;
		const beside = (group, cell) => this.pick(group.filter((one) => neighbours[one].includes(cell)));
		if (cells.length > 0) return [beside(ones, cells[0]), others && beside(others, cells.at(-1))];
		const first = this.pick(ones.filter((one) => neighbours[one].some((n) => others.includes(n))));
		return [first, beside(others, first)];
	}
	/** Chooses the cells of the junctions still open on a corridor, and builds the corridor in pieces between them. */
	divide(floor, stretch, candidates) {
		const { building } = this;
		const { cells, ids, at, path, next } = stretch;
		for (const cell of cells) building.mark(floor, cell, -1);
		ids.forEach((id, i) => {
			at[i] ??= cells.indexOf(this.pick(candidates(id)));
		});
		const [first, last] = this.endsOf(building.rooms[stretch.from].cells, building.rooms[stretch.to].cells, cells);
		let before = first;
		let done = 0;
		const step = (to) => ({
			from: path[path.indexOf(to) - 1],
			to
		});
		ids.forEach((id, i) => {
			const position = at[i];
			this.buildCorridor(floor, before, cells.slice(done, position), cells[position], step(id));
			this.placeRooms.set(id, building.addRoom("corridor", floor, [cells[position]], { place: id }));
			[before, done] = [cells[position], position + 1];
		});
		this.buildCorridor(floor, before, cells.slice(done), last, step(next));
	}
	/** Opens a corridor from one cell to another, through its own cells if it has any. */
	buildCorridor(floor, first, cells, last, connection) {
		const { building } = this;
		const chain = [
			first,
			...cells,
			...last === null ? [] : [last]
		];
		chain.slice(1).forEach((cell, i) => building.open(floor, chain[i], cell));
		const kindAt = (cell) => building.curtain[cell] ? "wallWalk" : floor > 1 && !building.isBuilt(floor - 1, cell) ? "bridge" : "corridor";
		let run = [];
		cells.forEach((cell, i) => {
			run.push(cell);
			const kind = kindAt(cell);
			if (i + 1 < cells.length && kindAt(cells[i + 1]) === kind) return;
			building.addRoom(kind, floor, run, { connection });
			if (kind === "corridor") building.buildUnder(run, floor);
			run = [];
		});
	}
};
var range$2 = (from, to) => Array.from({ length: Math.max(to - from + 1, 0) }, (_, i) => from + i);
/** How many cells such a room would have, just after a stair and just before a destination room, give or take. */
var SIZES = {
	large: [4, 8],
	grand: [5, 12]
};
/** It has at least so many cells, and so many that were not corridor. */
var FEWEST = {
	cells: 4,
	new: 2
};
/** The longest stretch of corridor that one room takes, and the most cells of each way that a junction's room does. Grand rooms take as much of a stretch as they can, so that a way goes through few of them. */
var LONGEST$1 = {
	large: 4,
	grand: 8
};
/** How often a cell or two of corridor is left between two rooms, where there could be another: never between grand ones. */
var REST = {
	large: .2,
	grand: 0
};
/** So far from any stair a room is as large as one can be, if there is no destination room to grow towards. */
var FAR = 6;
/** What a route arrives in, and goes on to. */
var ENDS$3 = /* @__PURE__ */ new Set(["destinationRoom", "topRoom"]);
var STARTS = /* @__PURE__ */ new Set([
	"gateHall",
	"stairTower",
	"straightStair",
	"stairwell"
]);
/**
* Makes rooms of some of a floor's corridors, and says which rooms are new: those, and what is left of the corridors.
*
* Every room takes cells of one route or one link only, with one junction at most, and opens no new way between two. So
* the routes stay as many and as separate as they were.
*/
function layRouteRooms({ building, floor, sizes, isHalf, isFree, isOurs }, rng) {
	const { lattice, rooms } = building;
	const owners = building.owner[floor];
	/** A junction in the middle of a bridge is corridor by name, with nothing built under it. */
	const isHeld = (cell) => floor === 1 || building.isBuilt(floor - 1, cell);
	const kept = /* @__PURE__ */ new Set([
		...building.arches.flatMap(({ cells }) => cells),
		...building.towers.flatMap(({ cells }) => cells),
		...building.stairwells.flatMap(({ cells }) => cells)
	]);
	const ways = /* @__PURE__ */ new Map();
	for (const { floor: on, one, other } of building.openings) {
		if (on !== floor) continue;
		for (const [from, to] of [[one, other], [other, one]]) ways.set(from, [...ways.get(from) ?? [], to]);
	}
	const isOpen = (one, other) => ways.get(one)?.includes(other) ?? false;
	/** The corridors' cells that can still be made rooms. */
	const left = /* @__PURE__ */ new Set();
	const corridors = rooms.flatMap(({ kind, floor: on, cells }, index) => kind === "corridor" && on === floor && cells.length > 0 ? [index] : []);
	for (const index of corridors) for (const cell of rooms[index].cells) if (isOurs(cell) && isHeld(cell) && !kept.has(cell) && building.curtain[cell] === 0 && ways.has(cell)) left.add(cell);
	const nextTo = (cell) => ways.get(cell).filter((n) => left.has(n));
	const fromStart = distancesFrom(STARTS);
	const fromEnd = distancesFrom(ENDS$3);
	/** How far each cell is by the corridors from rooms of these kinds. */
	function distancesFrom(kinds) {
		const far = /* @__PURE__ */ new Map();
		for (const cell of left) if (ways.get(cell).some((n) => owners[n] >= 0 && kinds.has(rooms[owners[n]].kind))) far.set(cell, 1);
		for (const cell of far.keys()) for (const n of nextTo(cell)) if (!far.has(n)) far.set(n, far.get(cell) + 1);
		return far;
	}
	/** How many cells a room here would have: few after a stair, and more the nearer to a destination room. */
	function wantedAt(part) {
		const [least, most] = SIZES[sizes];
		const start = Math.min(...part.map((cell) => fromStart.get(cell) ?? FAR));
		const end = Math.min(...part.map((cell) => fromEnd.get(cell) ?? 1e400));
		const share = end === 1e400 ? Math.min(1, (start - 1) / FAR) : start / (start + end);
		return Math.round(least + (most - least) * share + (rng() - .5) * 2);
	}
	const placeAt = (cell) => rooms[owners[cell]].place;
	const made = [];
	const isOnLine = (cell) => isHalf && lattice.b(cell) === 0;
	/** Some cells of a room with free cells round them, up to as many as are wanted. */
	function grown(part, wanted) {
		const still = building.keptBy(part);
		const mayCross = part.some(isOnLine);
		const own = new Set(part);
		const group = [...part];
		const beside = /* @__PURE__ */ new Map();
		const look = (cell) => {
			for (const n of lattice.neighbours[cell]) if (n >= 0 && !own.has(n) && !kept.has(n) && building.curtain[n] === 0 && isFree(n) && (mayCross || !isOnLine(n))) beside.set(n, .5 * rng());
		};
		part.forEach(look);
		while (group.length < wanted && beside.size > 0) {
			let [best, most] = [-1, -1];
			for (const [cell, chance] of beside) {
				const touch = chance + lattice.neighbours[cell].reduce((sum, n) => sum + (own.has(n) ? 1 : 0), 0);
				if (touch > most) [best, most] = [cell, touch];
			}
			beside.delete(best);
			const more = [...new Set(still.map((motion) => building.image(motion, best)))];
			if (building.motionCount > 1 && building.keptBy([...group, ...more])?.length !== still.length) continue;
			for (const cell of more) {
				own.add(cell);
				group.push(cell);
				beside.delete(cell);
			}
			more.forEach(look);
		}
		return group;
	}
	/** Makes a room of a stretch of corridor and the free cells round it, if there are enough. */
	function make(part) {
		if (building.keptBy(part) === null || part.some(isOnLine) && !part.every(isOnLine)) return false;
		const group = grown(part, Math.max(FEWEST.cells, part.length + FEWEST.new, wantedAt(part)));
		if (group.length < FEWEST.cells || group.length < part.length + FEWEST.new) return false;
		made.push(...building.partRoom(floor, group, "chamber", isOpen));
		for (const cell of building.withImages(part)) left.delete(cell);
		return true;
	}
	const shuffled = (cells) => [...cells].map((cell) => [rng(), cell]).sort((x, y) => x[0] - y[0]).map(([, cell]) => cell);
	rooms.slice().forEach(({ kind, floor: on, floorsHigh, cells }, index) => {
		if (kind !== "destinationRoom" || on !== floor || floorsHigh > 1 || cells.length === 0 || cells.length > 2) return;
		if (rooms[index].cells.length === 0 || cells.some((cell) => kept.has(cell) || !isOurs(cell))) return;
		const group = grown(cells, FEWEST.cells);
		if (group.length > cells.length) made.push(...building.partRoom(floor, group, kind, isOpen));
	});
	for (const cell of shuffled([...left].filter((one) => ways.get(one).length > 2))) {
		if (!left.has(cell)) continue;
		const part = [cell];
		for (const n of nextTo(cell)) if (part.length <= 2 && placeAt(n) === null && !part.includes(n)) part.push(n);
		if (!make(part)) make([cell]);
	}
	const isEnd = (cell) => nextTo(cell).length < 2;
	const walked = /* @__PURE__ */ new Set();
	for (const start of shuffled([...left].filter(isEnd))) {
		if (!left.has(start) || walked.has(start)) continue;
		const line = [start];
		walked.add(start);
		for (const here of line) {
			const next = nextTo(here).find((n) => !walked.has(n));
			if (next !== void 0) {
				walked.add(next);
				line.push(next);
			}
		}
		for (let at = 0; at < line.length;) {
			if (rng() < REST[sizes]) {
				at++;
				continue;
			}
			let part = line.slice(at, at + (sizes === "grand" ? LONGEST$1.grand : 2 + Math.floor(rng() * (LONGEST$1.large - 1))));
			const own = part.findIndex((cell, i) => !left.has(cell) || i > 0 && !ways.get(part[i - 1]).includes(cell));
			if (own >= 0) part = part.slice(0, own);
			const second = part.map((cell, i) => ({
				cell,
				i
			})).filter(({ cell }) => placeAt(cell) !== null)[1];
			if (second) part = part.slice(0, second.i);
			at += part.length > 0 && make(part) ? part.length : 1;
		}
	}
	for (const index of corridors) {
		const { cells } = rooms[index];
		if (cells.length === 0) continue;
		const seen = /* @__PURE__ */ new Set();
		const stretches = cells.flatMap((first) => {
			if (seen.has(first)) return [];
			seen.add(first);
			const stretch = [first];
			for (const cell of stretch) for (const n of ways.get(cell) ?? []) {
				if (owners[n] !== index || seen.has(n)) continue;
				seen.add(n);
				stretch.push(n);
			}
			return [stretch];
		});
		for (const stretch of stretches.slice(1)) if (owners[stretch[0]] === index) made.push(...building.partRoom(floor, stretch, "corridor", isOpen));
	}
	return made;
}
/** The same on every floor, for a castle whose wings are to differ: its routes stay symmetric, and so do their rooms. */
function layRoomsOnRoutes(building, sizes, rng) {
	for (let floor = 1; floor <= building.mainFloors; floor++) layRouteRooms({
		building,
		floor,
		sizes,
		isHalf: false,
		isFree: (cell) => building.isFree(floor, cell) && building.isRoomy(floor, cell),
		isOurs: () => true
	}, rng);
}
// ../edsaperia/castle/src/floorplan/fillIn.ts
/** Rooms of the castle's own hang from these, best first. Never from the top room, whose ways in are counted. */
var HANGS_FROM = {
	courtyard: 0,
	corridor: 0,
	gateHall: 1,
	greatHall: 1,
	wallWalk: 1.5,
	destinationRoom: 2,
	chamber: 2.5,
	towerRoom: 3
};
/** The sizes of chambers to try, as [along a, along b]. */
var CHAMBERS = [
	[2, 2],
	[2, 2],
	[2, 3],
	[3, 2],
	[3, 3],
	[1, 2],
	[2, 1],
	[2, 4],
	[4, 2]
];
var GREAT_HALLS = [
	[3, 5],
	[5, 3],
	[3, 4],
	[4, 3],
	[2, 4],
	[4, 2]
];
var SMALLEST_COURT = 3;
/** Rooms of this many cells are large enough, and take in a closet only if no other can. */
var ROOMY = {
	usual: 0,
	large: 9,
	grand: 14
};
/** What a closet can be a bay of, if there is no room beside it that is still to get its way in. */
var BAYS_OF = /* @__PURE__ */ new Set([
	"corridor",
	"destinationRoom",
	"chamber"
]);
var rectangleOf = (deep, wide) => Array.from({ length: deep * wide }, (_, i) => [Math.floor(i / wide), i % wide]);
var CROSS = [
	[0, 1],
	[1, 0],
	[1, 1],
	[1, 2],
	[2, 1]
];
var RING = rectangleOf(3, 3).filter(([a, b]) => a !== 1 || b !== 1);
var L_SHAPE = rectangleOf(3, 3).filter(([a, b]) => a < 1 || b < 1);
var WIDE_L = rectangleOf(4, 4).filter(([a, b]) => a < 2 || b < 2);
var T_SHAPE = [
	...rectangleOf(1, 5),
	[1, 2],
	[2, 2]
];
/** Larger rooms, each drawn as often as it stands here. */
var LARGE_ROOMS = {
	usual: [],
	large: [
		rectangleOf(3, 3),
		rectangleOf(3, 4),
		rectangleOf(4, 3),
		rectangleOf(2, 4),
		rectangleOf(4, 2),
		rectangleOf(2, 5),
		rectangleOf(3, 3),
		CROSS,
		L_SHAPE,
		RING
	],
	grand: [
		rectangleOf(4, 4),
		rectangleOf(3, 5),
		rectangleOf(5, 3),
		rectangleOf(3, 4),
		rectangleOf(4, 3),
		rectangleOf(2, 6),
		rectangleOf(6, 2),
		rectangleOf(3, 3),
		CROSS,
		RING,
		WIDE_L,
		L_SHAPE,
		T_SHAPE
	]
};
/**
* Fills everything that is built but not yet used with rooms, and gives each one way in, so that every room can be
* reached and no new way round is made. Ground that is not built on becomes courtyards. In a building with a symmetry
* each is done together with its images.
*/
function fillIn(building, { topRoom, isHalf = false, within, sizes = "usual", besides = sizes, keepsCorridors = false, closed, fromWall }, rng) {
	building.endReserve();
	const { lattice, floors } = building;
	const cells = Array.from({ length: lattice.count }, (_, cell) => cell).filter((cell) => building.inside[cell] && (!within || within.has(cell)));
	const isOurs = new Uint8Array(lattice.count);
	for (const cell of cells) isOurs[cell] = 1;
	const spanned = new Set(building.arches.flatMap(({ cells: own }) => own));
	/** Rooms from here on are the castle's own. */
	const first = building.rooms.length;
	/** Those that have a way in already, and those of them that a route or a link goes through. */
	const arrivals = /* @__PURE__ */ new Set();
	const onRoutes = /* @__PURE__ */ new Set();
	if (!within) buildTowerStairs();
	/** Gives each great tower its own stairs, from its foot to its top. */
	function buildTowerStairs() {
		for (const { from, to, stem, climb: { landing, stairs } } of building.towers) {
			if (building.owner[to][landing] >= 0) continue;
			const lowest = stem ? from - 2 : from;
			for (let floor = stem ? from - 1 : from; floor <= to; floor++) {
				building.addRoom("corridor", floor, [landing]);
				if (floor > 1) for (const cell of building.withImages([landing])) arrivals.add(building.owner[floor][cell]);
			}
			for (let floor = lowest; floor < to; floor++) {
				const cell = stairs[floor % 2];
				const room = building.addRoom("stairTower", floor, [cell], { floorsHigh: 2 });
				building.addStair({
					kind: "spiral",
					room,
					floor,
					cell
				});
				building.open(floor, landing, cell);
				building.open(floor + 1, cell, landing);
			}
		}
	}
	/** Whether a cell on a floor still waits for a room: built, or a place on the wall-walk. */
	const waits = (floor, cell) => isOurs[cell] === 1 && building.isFree(floor, cell) && (building.curtain[cell] ? building.isWallWalk(floor, cell) : building.isRoomy(floor, cell));
	const canHang = (floor, cell) => {
		const owner = building.owner[floor][cell];
		return owner >= 0 && !building.unhung.has(owner) && !closed?.has(building.rooms[owner].place ?? "") && building.rooms[owner].floor === floor && HANGS_FROM[building.rooms[owner].kind] !== void 0;
	};
	/** Cells joined to each other, over those for which `belongs` holds. */
	function groups(belongs) {
		const seen = /* @__PURE__ */ new Set();
		return cells.filter(belongs).flatMap((first) => {
			if (seen.has(first)) return [];
			seen.add(first);
			const group = [first];
			for (const cell of group) for (const n of lattice.neighbours[cell]) if (n >= 0 && isOurs[n] && building.inside[n] && !seen.has(n) && belongs(n)) {
				seen.add(n);
				group.push(n);
			}
			return [group];
		});
	}
	/** Whether a corridor or a room can be reached from a door without going through the stair behind it. */
	function leadsOut(floor, door, tower, counts = canHang) {
		const seen = /* @__PURE__ */ new Set([tower, door]);
		const queue = [door];
		for (const cell of queue) for (const n of lattice.neighbours[cell]) {
			if (n < 0 || seen.has(n)) continue;
			if (counts(floor, n)) return true;
			seen.add(n);
			if (waits(floor, n)) queue.push(n);
		}
		return false;
	}
	for (const court of groups((cell) => building.isFree(1, cell) && !waits(1, cell))) {
		if (!building.isFree(1, court[0])) continue;
		const beside = court.flatMap((cell) => lattice.neighbours[cell].map((n) => n < 0 ? -1 : building.owner[1][n])).find((index) => index >= 0 && building.rooms[index].kind === "courtyard");
		if (beside !== void 0) extendCourt(beside, court);
		else if (court.length < SMALLEST_COURT && !within) building.buildUnder(court, 1);
		else building.addRoom("courtyard", 1, court);
	}
	/** Adds more ground to a court that has its way in. */
	function extendCourt(index, court) {
		const room = building.rooms[index];
		const added = new Set(court);
		for (const cell of court) building.owner[1][cell] = index;
		room.cells = [...room.cells, ...court];
		for (const one of court) for (const n of lattice.neighbours[one]) if (n >= 0 && building.owner[1][n] === index && (n > one || !added.has(n))) building.open(1, one, n);
	}
	if (!within && !building.rooms.some(({ kind }) => kind === "courtyard")) throw new DeadEnd("no ground is left for a courtyard");
	reachFarBank();
	for (let floor = 2; floor <= floors; floor++) for (const part of groups((cell) => waits(floor, cell) || canHang(floor, cell))) {
		if (part.some((cell) => canHang(floor, cell))) continue;
		if (!ownStair(part, floor - 1, floor - 1) && !within) for (const cell of part) if (building.curtain[cell]) building.inside[cell] = 0;
		else if (floor <= building.support[cell] || building.owner.slice(floor + 1).some((above) => above[cell] >= 0 || above[cell] === -2)) building.owner[floor][cell] = -2;
		else if (building.spanFrom[cell] > 0 && floor >= building.spanFrom[cell]) building.spanTo[cell] = Math.min(building.spanTo[cell], floor - 1);
		else building.height[cell] = Math.min(building.height[cell], floor - 1);
	}
	/**
	* Gives a part of a floor a stair of its own to the floor above or below it, one of which can be reached. `foot` is
	* the stair's lower floor, and `from` the one it is reached from. Whether there was space.
	*/
	function ownStair(part, foot, from, counts = canHang) {
		const best = part.flatMap((tower) => lattice.neighbours[tower].flatMap((door) => {
			const usable = [tower, door].every((cell) => cell >= 0 && waits(foot + 1, cell) && waits(foot, cell) && !building.curtain[cell]);
			const oneDoor = () => (!isHalf || lattice.b(tower) !== 0 || lattice.b(door) === 0) && keepsWith(tower, door);
			return usable && oneDoor() && building.canBeOctagon(tower) && leadsOut(from, door, tower, counts) ? [{
				tower,
				door,
				score: (building.octagons.has(tower) ? -1 : 0) + rng()
			}] : [];
		})).sort((x, y) => x.score - y.score)[0];
		if (!best) return false;
		building.addOctagon(best.tower);
		const room = building.addRoom("stairTower", foot, [best.tower], { floorsHigh: 2 });
		building.addStair({
			kind: "spiral",
			room,
			floor: foot,
			cell: best.tower
		});
		building.addRoom("corridor", foot, [best.door]);
		building.addRoom("corridor", foot + 1, [best.door]);
		const arrives = from === foot ? foot + 1 : foot;
		for (const cell of building.withImages([best.door])) arrivals.add(building.owner[arrives][cell]);
		building.open(foot, best.door, best.tower);
		building.open(foot + 1, best.tower, best.door);
		return true;
	}
	/**
	* Over a river nobody crosses at ground level, so what stands on the far bank is reached from above: from the lowest
	* floor that a route comes to, down to the ground a floor at a time.
	*/
	function reachFarBank() {
		if (building.lowest < 2) return;
		const ofTowers = new Set(building.towers.flatMap(({ cells: own }) => own));
		const isReachable = (floor, cell) => canHang(floor, cell) && !ofTowers.has(cell) && building.rooms[building.owner[floor][cell]].kind !== "courtyard";
		const isReached = (floor, part) => part.some((cell) => isReachable(floor, cell));
		const onGround = () => groups((cell) => waits(1, cell) || canHang(1, cell));
		const cutOff = new Set(onGround().filter((part) => !isReached(1, part)).flat());
		for (let floor = building.mainFloors - 1; floor >= 1; floor--) {
			const parts = floor === 1 ? onGround() : groups((cell) => waits(floor, cell) || canHang(floor, cell));
			for (const part of parts) if (!isReached(floor, part) && part.some((cell) => cutOff.has(cell))) ownStair(part, floor, floor + 1, isReachable);
		}
	}
	/** Whether every motion that leaves a stair where it is leaves its door too. */
	function keepsWith(tower, door) {
		return building.keptBy([tower]).every((motion) => building.image(motion, door) === door);
	}
	const add = (kind, floor, group, floorsHigh = 1) => {
		building.addRoom(kind, floor, group, { floorsHigh });
	};
	/** A rectangle of waiting cells with this corner, or null. */
	function rectangle(corner, deep, wide, onFloors) {
		const group = [];
		for (let i = 0; i < deep; i++) for (let j = 0; j < wide; j++) {
			const cell = lattice.at(lattice.a(corner) + i, lattice.b(corner) + j);
			if (cell < 0 || building.curtain[cell] || !onFloors.every((floor) => waits(floor, cell))) return null;
			group.push(cell);
		}
		return building.keptBy(group) && group;
	}
	const pick = (choices) => choices[Math.floor(rng() * choices.length)];
	/** Large rooms, and some of odd shapes, from a corner on. */
	const LARGE = LARGE_ROOMS[sizes];
	/**
	* The cells for a large room: the first of a few shapes that fits from here, and then any cell beside it that would be
	* left alone. And how many floors high it is.
	*/
	function largeRoom(floor, corner) {
		const onAll = (group, high) => group.every((cell) => cell >= 0 && !building.curtain[cell] && Array.from({ length: high }, (_, i) => floor + i).every((on) => on <= floors && waits(on, cell)));
		for (let attempt = 0; attempt < (besides === "grand" ? 10 : 6); attempt++) {
			const shape = pick(LARGE);
			const [first] = shape;
			const group = shape.map(([a, b]) => lattice.at(lattice.a(corner) + a - first[0], lattice.b(corner) + b - first[1]));
			if (!onAll(group, 1) || group.some((cell) => spanned.has(cell)) || !building.keptBy(group)) continue;
			const wanted = rng() < (besides === "grand" ? .45 : .2) ? 2 + Math.floor(rng() * (besides === "grand" ? 2 : 1)) : 1;
			let floorsHigh = 1;
			while (floorsHigh < wanted && onAll(group, floorsHigh + 1) && !group.some((cell) => building.spanFrom[cell] > 0 || building.height[cell] > building.mainFloors)) floorsHigh++;
			if (floorsHigh > 1) return {
				group,
				floorsHigh
			};
			const own = new Set(group);
			for (const cell of group) for (const n of lattice.neighbours[cell]) {
				if (n < 0 || own.has(n) || spanned.has(n) || building.curtain[n] || !waits(floor, n) || !lattice.neighbours[n].every((beyond) => beyond < 0 || own.has(beyond) || !waits(floor, beyond))) continue;
				if (!building.keptBy([...own, n])) continue;
				own.add(n);
				group.push(n);
			}
			return {
				group,
				floorsHigh
			};
		}
		return null;
	}
	/** Up to this many waiting cells that hang together, the nearest to a corner first. */
	function leftOver(floor, corner, most) {
		const group = [corner];
		for (const cell of group) for (const n of lattice.neighbours[cell]) if (group.length < most && n >= 0 && !group.includes(n) && !building.curtain[n] && !spanned.has(n) && waits(floor, n)) group.push(n);
		return group;
	}
	for (const [deep, wide] of floors > 2 && !building.rooms.some(({ kind, cells: own }) => kind === "greatHall" && own.length > 0) ? GREAT_HALLS : []) {
		const places = cells.map((corner) => rectangle(corner, deep, wide, [1, 2])).filter((group) => group !== null);
		if (places.length === 0) continue;
		add("greatHall", 1, pick(places), 2);
		break;
	}
	for (let floor = 1; floor <= floors; floor++) {
		if (topRoom.every((cell) => waits(floor, cell))) add("chamber", floor, topRoom.slice());
		if (sizes !== "usual" && !keepsCorridors) {
			const own = layRouteRooms({
				building,
				floor,
				sizes,
				isHalf,
				isFree: (cell) => waits(floor, cell),
				isOurs: (cell) => isOurs[cell] === 1 && building.owner[floor][cell] < first
			}, rng);
			for (const index of own) {
				arrivals.add(index);
				onRoutes.add(index);
			}
		}
		for (const stretch of groups((cell) => building.isWallWalk(floor, cell) && waits(floor, cell) && !building.octagons.has(cell))) if (waits(floor, stretch[0])) add("wallWalk", floor, stretch);
		for (const cell of cells) if (building.octagons.has(cell) && waits(floor, cell)) add("towerRoom", floor, [cell]);
		const order = cells.map((cell) => [rng(), cell]).sort((x, y) => x[0] - y[0]).map(([, cell]) => cell);
		if (sizes !== "usual") {
			for (const corner of order) {
				const large = waits(floor, corner) && !spanned.has(corner) ? largeRoom(floor, corner) : null;
				if (large) add(large.floorsHigh > 1 && large.group.length >= 6 ? "greatHall" : "chamber", floor, large.group, large.floorsHigh);
			}
			for (const corner of order) {
				if (!waits(floor, corner) || spanned.has(corner)) continue;
				const group = leftOver(floor, corner, besides === "grand" ? 7 : 5);
				if (building.keptBy(group)) add("chamber", floor, group);
			}
		}
		for (const corner of order) {
			if (!waits(floor, corner)) continue;
			const [deep, wide] = pick(CHAMBERS);
			add("chamber", floor, rectangle(corner, deep, wide, [floor]) ?? rectangle(corner, 1, 2, [floor]) ?? rectangle(corner, 2, 1, [floor]) ?? [corner]);
		}
		if (sizes !== "usual") joinClosets(floor);
		hangRooms(floor);
	}
	if (building.lowest > 1 && !within) checkReached();
	/** Makes sure that nobody has to be on the far bank already to get there. */
	function checkReached() {
		const next = /* @__PURE__ */ new Map();
		const join = (one, other) => {
			for (const [from, to] of [[one, other], [other, one]]) next.set(from, [...next.get(from) ?? [], to]);
		};
		for (const { floor, one, other } of building.openings) join(`${floor}/${one}`, `${floor}/${other}`);
		for (const { floor, cell, arrives = cell } of building.stairs) join(`${floor}/${cell}`, `${floor + 1}/${arrives}`);
		const hall = building.rooms.find(({ kind }) => kind === "gateHall");
		const seen = /* @__PURE__ */ new Set([`1/${hall.cells[0]}`]);
		for (const here of seen) for (const there of next.get(here) ?? []) seen.add(there);
		if (building.rooms.some(({ kind, floor, cells: own }) => own.length > 0 && kind !== "stairwell" && !own.some((cell) => seen.has(`${floor}/${cell}`)))) throw new DeadEnd("part of the far bank cannot be reached");
	}
	/**
	* Leaves no closets: a room of one or two cells joins the smallest room of the castle's own beside it, or else is a bay
	* of a corridor or of another room beside it. A tower room joins only a room of the castle's own, and stays a room by
	* itself where there is none. And a destination room so small takes in a room of the castle's own beside it.
	*/
	function joinClosets(floor) {
		const isOwn = (index) => index >= first && !onRoutes.has(index) && (building.rooms[index].kind === "chamber" || building.rooms[index].kind === "towerRoom");
		const isLow = (index) => building.rooms[index].floorsHigh === 1 && !building.unhung.has(index);
		/** The rooms beside one. None that is off a block on arches for one that is on it, which would leave the block with a room fewer. */
		const beside = (index) => {
			const { cells: own } = building.rooms[index];
			return [...new Set(own.flatMap((cell) => lattice.neighbours[cell].flatMap((n) => {
				const other = n < 0 || building.curtain[n] ? -1 : building.owner[floor][n];
				return other >= 0 && other !== index && building.rooms[other].floor === floor && (spanned.has(n) || !spanned.has(own[0])) ? [other] : [];
			})))];
		};
		const small = building.rooms.flatMap((room, index) => index >= first && room.floor === floor && isOwn(index) && isLow(index) && room.cells.length > 0 && room.cells.length <= 2 && !building.curtain[room.cells[0]] ? [index] : []);
		const size = (index) => building.rooms[index].cells.length;
		/** How well a room would do to join: a small one best, and one that is large enough already only if there is no other. */
		const byFit = (rooms) => rooms.map((index) => ({
			index,
			score: size(index) + (size(index) >= ROOMY[sizes] ? 50 : 0) + rng()
		})).sort((x, y) => x.score - y.score).map(({ index }) => index);
		/** On the mirror line of a half, a bay would tie a corridor to its own image, and so one route to another. */
		const keepsApart = (cells, host) => !isHalf || !cells.some((cell) => lattice.b(cell) === 0) || building.rooms[host].cells.some((cell) => lattice.b(cell) === 0);
		building.rooms.forEach((room, index) => {
			if (room.floor !== floor || room.kind !== "destinationRoom" || !isLow(index) || size(index) === 0) return;
			while (size(index) <= 2) {
				const own = byFit(beside(index).filter((other) => isOwn(other) && isLow(other) && keepsApart(building.rooms[other].cells, index)));
				const cellsOf = new Map(own.map((other) => [other, building.withImages(building.rooms[other].cells)]));
				const joined = own.find((other) => building.joinRoom(other, index));
				if (joined === void 0) return;
				openBay(floor, cellsOf.get(joined));
			}
		});
		for (const index of small) {
			if (size(index) === 0 || size(index) > 2) continue;
			const isTower = building.rooms[index].kind === "towerRoom";
			const [corner] = building.rooms[index].cells;
			const to = byFit(beside(index).filter((other) => isOwn(other) && isLow(other))).find((other) => building.joinRoom(index, other, true));
			if (to === void 0) continue;
			if (isTower || building.rooms[to].kind === "towerRoom") for (const cell of building.withImages([corner])) building.rooms[building.owner[floor][cell]].kind = "chamber";
		}
		for (const index of small) {
			const { kind, cells: own } = building.rooms[index];
			if (own.length === 0 || own.length > 2 || kind === "towerRoom") continue;
			const bay = building.withImages(own);
			const hosts = beside(index).filter((other) => keepsApart(own, other) && !isOwn(other) && isLow(other) && BAYS_OF.has(building.rooms[other].kind));
			hosts.sort((x, y) => Number(building.rooms[x].kind === "corridor" && building.rooms[x].place !== null) - Number(building.rooms[y].kind === "corridor" && building.rooms[y].place !== null));
			const host = hosts.find((other) => building.joinRoom(index, other));
			if (host !== void 0 && (host < first || arrivals.has(host))) openBay(floor, bay);
		}
	}
	/** Opens cells that have joined a room with ways of its own to the rest of it. */
	function openBay(floor, bay) {
		const isNew = new Set(bay);
		const owners = building.owner[floor];
		for (const one of bay) {
			const [a, b] = [lattice.a(one), lattice.b(one)];
			const across = building.octagons.has(one) ? [
				[1, 1],
				[1, -1],
				[-1, 1],
				[-1, -1]
			].map(([da, db]) => lattice.at(a + da, b + db)).filter((n) => building.octagons.has(n)) : [];
			for (const other of [...lattice.neighbours[one], ...across]) if (other >= 0 && owners[other] === owners[one] && (!isNew.has(other) || other > one)) building.openings.push({
				floor,
				one,
				other
			});
		}
	}
	/** Gives each room of the castle's own on this floor one way in, working outwards from the rooms already reached. */
	function hangRooms(floor) {
		const here = building.rooms.flatMap((room, index) => room.floor === floor ? [index] : []);
		const waiting = new Set(here.filter((index) => (index >= first || building.unhung.has(index)) && !arrivals.has(index) && building.rooms[index].kind !== "stairTower"));
		const ways = [];
		/** Rooms on the path that somebody comes to over the wall, and what opens from them. */
		const onTheirPath = new Set(fromWall ? here.filter((index) => {
			const { place, connection } = building.rooms[index];
			return place !== null ? fromWall.has(place) : connection !== null && fromWall.has(connection.from) && fromWall.has(connection.to);
		}) : []);
		const lateFor = (index, to) => fromWall && building.rooms[building.owner[floor][to]].kind === "wallWalk" && !onTheirPath.has(index) ? 20 : 0;
		const lookFrom = (index) => {
			const rank = HANGS_FROM[building.rooms[index].kind];
			if (rank === void 0 || closed?.has(building.rooms[index].place ?? "")) return;
			const isLast = building.lowest > 1 && building.towers.some(({ climb }) => climb.landing === building.rooms[index].cells[0]);
			for (const from of building.rooms[index].cells) for (const to of lattice.neighbours[from]) if (to >= 0 && waiting.has(building.owner[floor][to])) ways.push({
				score: rank + (isLast ? 9 : 0) + lateFor(index, to) + rng(),
				from,
				to
			});
		};
		for (const index of here) if (!waiting.has(index)) lookFrom(index);
		while (ways.length > 0) {
			const best = ways.reduce((least, way, i) => way.score < ways[least].score ? i : least, 0);
			const [{ from, to }] = ways.splice(best, 1);
			const index = building.owner[floor][to];
			if (!waiting.has(index)) continue;
			building.open(floor, from, to);
			building.openInside(building.rooms[index].cells, floor);
			for (const image of new Set(building.withImages([to]).map((cell) => building.owner[floor][cell]))) {
				waiting.delete(image);
				building.unhung.delete(image);
				if (onTheirPath.has(building.owner[floor][from])) onTheirPath.add(image);
				lookFrom(image);
			}
		}
		for (const index of waiting) {
			const room = building.rooms[index];
			if (building.unhung.has(index)) {
				if (within) continue;
				throw new DeadEnd("a great hall cannot be reached");
			}
			if (room.kind === "corridor" || room.kind === "courtyard" && !within) throw new DeadEnd(`a ${room.kind} cannot be reached`);
			for (let f = floor; f < floor + room.floorsHigh; f++) for (const cell of room.cells) building.owner[f][cell] = within ? -1 : -2;
			room.cells = [];
		}
	}
}
// ../edsaperia/castle/src/floorplan/layOutRound.ts
/** Rooms that are the same on both sides of a mirror line through their anchor, whichever way it runs. */
var LINE_SHAPES = [
	rect(3, 3),
	OCTAGON_HALL,
	...[
		[1, 3],
		[2, 3],
		[3, 1],
		[3, 2]
	].map(([deep, wide]) => ({ cells: range$2(0, deep - 1).flatMap((i) => range$2(0, wide - 1).map((j) => [wide === 3 ? i : i - 1, wide === 3 ? j - 1 : j])) }))
];
var CENTRED = { cells: range$2(-1, 1).flatMap((a) => range$2(-1, 1).map((b) => [a, b])) };
/** For eight paths: five cells across, without its corners. */
var LARGE_CENTRED = { cells: range$2(-2, 2).flatMap((a) => range$2(-2, 2).map((b) => [a, b])).filter(([a, b]) => Math.abs(a) + Math.abs(b) < 4) };
/**
* Lays a castle out so that it is symmetric about its middle. The top room stands in the very middle, over a hall that
* runs in from a gate on each image of the front. One sector's paths are laid out, and the building does
* everything to all the images as well.
*
* With mirrors, a path keeps to the wedge between two mirror lines, since on a line it would meet its own image. With
* turns alone it may go anywhere, so long as it keeps clear of its images; so on one floor it can pass over where
* an image went on the floor below.
*/
function layOutRound(request, symmetry) {
	return new RoundLayoutMaker(request, symmetry).make();
}
var RoundLayoutMaker = class extends LayoutMaker {
	symmetry;
	/** The sector's paths: those off the mirror lines, and the one on the line in through the gate, if there is one. */
	free = [];
	ray = null;
	/** The place of the sector that each place is an image of, and by which motion. */
	origins = /* @__PURE__ */ new Map();
	/** The motions that leave each place of the sector where it is. */
	keptBy = /* @__PURE__ */ new Map();
	mirrors;
	centre;
	constructor(request, symmetry) {
		super(request, new Building(request.lattice, request.topology.floors + storeysAbove(request.grand), request.topology.floors, MOTIONS[symmetry]));
		this.symmetry = symmetry;
		const { images, sector } = request.topology.round;
		this.building.namePlaces(images);
		this.centre = request.lattice.at(0, 0);
		this.mirrors = MOTIONS[symmetry].flatMap((motion, i) => isMirror(motion) ? [i] : []);
		for (const id of sector) {
			images.forEach((image, motion) => {
				if (!this.origins.has(image[id])) this.origins.set(image[id], {
					own: id,
					motion
				});
			});
			this.keptBy.set(id, images.flatMap((image, motion) => image[id] === id ? [motion] : []));
		}
		const own = new Set(sector);
		request.topology.paths.forEach((path, i) => {
			if (!path.every((id) => own.has(id))) return;
			if (this.keptBy.get(path[1]).length === 1) this.free.push(i);
			else this.ray = i;
		});
	}
	make() {
		this.chooseSides();
		this.findLinks();
		this.buildCurtainWall();
		this.setTopRoom(this.centre);
		if (this.ray !== null) this.layOutRay(this.ray);
		this.buildGateHall();
		this.buildUp();
		this.openGorge();
		this.placeGrandThings();
		this.layOutFrom(1);
		return {
			building: this.building,
			gateHall: this.gateHall,
			topRoom: this.topRoom,
			crown: this.crown,
			core: this.core,
			scaledKeep: this.scaledKeep
		};
	}
	get copies() {
		return this.building.motionCount;
	}
	linePath() {
		return this.ray;
	}
	freePaths() {
		return this.free;
	}
	get pathSide() {
		return "half";
	}
	chooseSides() {
		for (const [id, motions] of this.keptBy) this.side.set(id, motions.length === 1 ? "half" : "line");
	}
	/** `half` is one sector between mirror lines, or everywhere but the middle if there are none. `line` is the way from the middle to the back. */
	onSide(cell, side) {
		const [a, b] = [this.lattice.a(cell), this.lattice.b(cell)];
		if (side === "all") return true;
		if (side === "line") return b === 0 && a > 0;
		switch (this.symmetry) {
			case "axisMirror": return a < b;
			case "twoMirrors": return a > 0 && b > 0;
			case "fourMirrors": return a > b && b > 0;
			default: return cell !== this.centre;
		}
	}
	locate(id) {
		return this.origins.get(id);
	}
	isBuiltTo() {
		return true;
	}
	meetsImage(from, to) {
		const { images } = this.topology.round;
		if (from === to || this.keptBy.get(this.locate(from).own).length > 1 || this.locate(from).own !== this.locate(to).own) return null;
		const mirror = this.mirrors.find((motion) => images[motion][from] === to);
		return mirror === void 0 ? null : (cell) => cell !== this.centre && this.building.image(mirror, cell) === cell;
	}
	/** One of each set of images: the first in the topology's order starts from the sector. */
	hungOn(floor) {
		const seen = /* @__PURE__ */ new Set();
		return super.hungOn(floor).filter(({ from, to }) => {
			if (seen.has(`${from} ${to}`)) return false;
			for (const image of this.topology.round.images) seen.add(`${image[from]} ${image[to]}`).add(`${image[to]} ${image[from]}`);
			return true;
		});
	}
	shapesFor(place) {
		if (this.keptBy.get(place).length === 1) return {
			wanted: ROOM_SHAPES,
			small: SMALL_SHAPES
		};
		if (this.keptBy.get(place).some((motion) => motion > 0 && !this.mirrors.includes(motion))) return {
			wanted: [CENTRED, OCTAGON_HALL],
			small: [CENTRED, rect(1, 1)]
		};
		return {
			wanted: LINE_SHAPES,
			small: [...LINE_SHAPES.slice(2), rect(1, 1)]
		};
	}
	isAnchor(cell, side) {
		return side !== "half" || this.onSide(cell, side);
	}
	mayStand(place, cells) {
		const [wanted, kept] = [this.keptBy.get(place), this.building.keptBy(cells)];
		if (!kept || kept.length !== wanted.length || kept.some((motion) => !wanted.includes(motion))) return false;
		return wanted.length > 1 || this.mirrors.length === 0 || cells.every((cell) => this.onSide(cell, "half"));
	}
	setTopRoom(centre) {
		const { building, floors, topology: { paths } } = this;
		const shape = paths.length >= 7 ? LARGE_CENTRED : this.ray === null && this.request.rng() < .5 ? OCTAGON_HALL : CENTRED;
		this.reach = Math.max(...shape.cells.map(([a]) => a));
		const cells = this.fit(shape, 0, 0, floors, 1);
		if (!cells) throw new DeadEnd("no space for the top room");
		this.topRoom = this.put(shape, cells, centre, "topRoom", floors, 1, "top-room");
		this.crown = centre;
		for (const cell of cells) this.core.add(cell);
		this.keepClearRound(cells, floors);
		building.buildUnder(cells, floors);
	}
	reach = 1;
	buildGateHall() {
		const { building, lattice, floors, walls: { deep, hall } } = this;
		const cells = hall.filter((cell) => building.isFree(1, cell));
		this.gateHall = building.addRoom("gateHall", 1, cells, { place: "entrance" });
		building.openInside(cells, 1);
		this.placeRooms.set("entrance", this.gateHall);
		building.buildUnder(hall, Math.min(floors, this.between(1, 2)));
		for (const cell of hall) for (const one of [cell, ...lattice.neighbours[cell]]) if (one >= 0) this.core.add(one);
		const gatehouse = {
			a0: -deep,
			a1: -deep + 2,
			b0: -2,
			b1: 2
		};
		this.buildUpTo(gatehouse, Math.min(floors, this.walkFloor + 1));
		this.addToCore(gatehouse);
	}
	/** The keep in the middle, a step down round it, and lower ranges along the wall, with courts between. */
	buildUp() {
		const { floors, walls: { deep, back, wide }, ringInset } = this;
		const roomsAtTop = this.topology.places.filter(({ kind, floor }) => kind === "destinationRoom" && floor === floors).length;
		const paths = this.topology.paths.length;
		const hasArches = this.request.grand.greatArches > 0;
		const area = 26 + (paths >= 5 && !hasArches ? 16 : 9) * paths + 9 * roomsAtTop;
		const [mostA, mostB] = [Math.min(deep, back), wide].map((reach) => reach - ringInset - 3);
		const swaps = MOTIONS[this.symmetry].some(({ aa }) => aa === 0);
		let [halfA, halfB] = [this.reach + 1, this.reach + 1];
		for (let i = 0; i < 30 && (2 * halfA + 1) * (2 * halfB + 1) < area; i++) {
			const growA = this.request.rng() < .5;
			if (growA || swaps) halfA = Math.min(halfA + 1, mostA);
			if (!growA || swaps) halfB = Math.min(halfB + 1, mostB);
		}
		const keep = {
			a0: -halfA,
			a1: halfA,
			b0: -halfB,
			b1: halfB
		};
		if (this.request.grand.scales > 1) {
			this.buildScaledKeep();
			this.buildRanges([mostA - this.scaledKeep, mostB - this.scaledKeep]);
			return;
		}
		if (this.symmetry === "eightfold") {
			const half = Math.min(halfA + 1, mostA - 1);
			this.buildEightSided(half, floors);
			if (floors >= 4 && half < mostA - 1) this.buildEightSided(half + 1, floors - 1);
			this.buildRanges([mostA - half, mostB - half]);
			return;
		}
		this.buildUpTo(keep, floors);
		this.addToCore(keep);
		if (floors >= 4 && halfA < mostA && halfB < mostB) this.buildUpTo({
			a0: -halfA - 1,
			a1: halfA + 1,
			b0: -halfB - 1,
			b1: halfB + 1
		}, floors - 1);
		this.buildRanges([mostA - halfA, mostB - halfB]);
	}
	/** Builds up an eight-sided block round the middle, its sides as nearly alike as the grid allows. */
	buildEightSided(half, floors) {
		const { lattice, building } = this;
		for (const cell of this.region) {
			const [a, b] = [Math.abs(lattice.a(cell)), Math.abs(lattice.b(cell))];
			if (Math.max(a, b) > half || a + b > Math.round(half * Math.SQRT2)) continue;
			building.buildUnder([cell], floors);
			if (floors === this.floors) this.core.add(cell);
		}
	}
	/** The lower ranges on each side that has the space for one, the same on all the images of a side. */
	buildRanges([spaceA, spaceB]) {
		const { building, floors, walkFloor: walk } = this;
		const sides = [
			[-1, 0],
			[1, 0],
			[0, -1],
			[0, 1]
		];
		const ranges = sides.map(([a, b]) => {
			return {
				first: Math.min(...MOTIONS[this.symmetry].map(({ aa, ab, ba, bb }) => sides.findIndex(([x, y]) => x === aa * a + ab * b && y === ba * a + bb * b))),
				depth: 0,
				height: 0
			};
		});
		ranges.forEach((one, i) => {
			if (one.first !== i) return;
			const space = i < 2 ? spaceA : spaceB;
			one.depth = this.request.grand.greatArches > 0 ? 0 : space >= 2 ? this.between(1, Math.min(2, space - 1)) + 0 : this.request.rng() < .3 ? 1 : 0;
			one.height = Math.min(floors, this.request.hasFreeWings ? walk : Math.max(walk, Math.round(floors * (.35 + .3 * this.request.rng()))));
		});
		for (const cell of this.region) {
			const { depth, height } = ranges[ranges[wallSide(this.lattice.a(cell), this.lattice.b(cell))].first];
			if (this.walls.depth[cell] <= this.ringInset + 1 + depth) building.buildUnder([cell], height);
		}
	}
	layOutRay(path) {
		const { building, lattice, floors, reach } = this;
		const last = Math.min(this.walls.deep, this.walls.back) - 1 - this.ringInset;
		/** Which way it goes on a floor: in towards the middle on the top one, and the other way on each one below. */
		const way = (floor) => (floors - floor) % 2 === 0 ? -1 : 1;
		const isDoor = (id) => typeof id === "string" && this.kindOf(id) === "waypoint";
		/** Where the stairs from this floor up can stand, with the pieces of the path on it and above, if the last one stands at `start`. */
		const goOn = (floor, stairs, roomDepth) => {
			const [start, ahead] = [stairs.at(-1), way(floor)];
			const items = this.pathPlaces[path][floor].map((id) => ({
				id,
				depth: this.kindOf(id) === "destinationRoom" ? roomDepth() : 1
			}));
			if (!isDoor(items[0]?.id)) items.unshift({
				id: null,
				depth: 1
			});
			if (floor < floors && !(isDoor(items.at(-1)?.id) && items.length > 1)) items.push({
				id: null,
				depth: 1
			});
			const length = items.reduce((sum, { depth }) => sum + depth, 0);
			const least = floor + 1 === floors || this.hasMiddleRoom(floor) || this.hasMiddleRoom(floor + 1) ? reach + 2 : 2;
			const spares = floor === floors ? [start - reach - 1 - length].filter((spare) => spare >= 0) : range$2(0, last).filter((spare) => {
				const end = start + ahead * (length + spare + 1);
				return end >= least && end <= last && stairs.every((stair) => Math.abs(stair - end) !== 1);
			});
			for (const spare of this.shuffled(spares)) {
				const next = floor === floors ? {
					stairs,
					pieces: []
				} : goOn(floor + 1, [...stairs, start + ahead * (length + spare + 1)], roomDepth);
				if (!next) continue;
				const gapAfter = this.between(0, Math.max(0, items.length - (floor === floors ? 1 : 2)));
				let at = start;
				const pieces = items.map(({ id, depth }, j) => {
					const [near, far] = [at + ahead, at + ahead * depth];
					at = far + (j === gapAfter ? ahead * spare : 0);
					return {
						id,
						from: Math.min(near, far),
						to: Math.max(near, far),
						floor
					};
				});
				return {
					stairs: next.stairs,
					pieces: [...pieces, ...next.pieces]
				};
			}
			return null;
		};
		for (let attempt = 0; attempt < 12; attempt++) {
			const found = this.shuffled(range$2(way(1) > 0 ? 3 : 2, way(1) > 0 ? last : last - 2)).reduce((so, first) => so ?? goOn(2, [first], () => this.request.rng() < 1 - attempt / 8 ? this.between(1, 3) : 1), null);
			if (!found) continue;
			const { stairs } = found;
			const door = stairs[0] - way(1);
			const placed = [{
				id: this.pathPlaces[path][1][0],
				from: door,
				to: door,
				floor: 1
			}, ...found.pieces];
			stairs.forEach((a, i) => {
				const floor = i + 1;
				const [cell, door] = [lattice.at(a, 0), lattice.at(a - way(floor), 0)];
				if (![floor, floor + 1].every((on) => building.isFree(on, cell) && building.isFree(on, door)) || !building.canBeOctagon(cell)) throw new DeadEnd("no space for a stair on the mirror line");
				building.addOctagon(cell);
				this.giveStair(path, floor, this.addStair(floor, "spiral", [cell], cell, door, door));
			});
			for (const { id, from, to, floor } of placed) {
				if (id === null || this.placeRooms.has(id)) continue;
				const isRoom = this.kindOf(id) === "destinationRoom";
				const shape = isRoom ? { cells: rect(to - from + 1, 3, -1).cells } : rect(1, 1);
				const cells = this.fit(shape, from, 0, floor, 1, true);
				if (!cells || !this.mayStand(id, cells)) throw new DeadEnd(`no space for ${id} on the mirror line`);
				this.put(shape, cells, lattice.at(from, 0), isRoom ? "destinationRoom" : "corridor", floor, 1, id);
			}
			return;
		}
		throw new DeadEnd("the path on the mirror line does not fit");
	}
	hasMiddleRoom(floor) {
		return this.topology.places.some(({ id, kind, floor: on }) => on === floor && kind === "destinationRoom" && this.topology.round.images.every((image) => image[id] === id));
	}
	straightWalk(floor, start, foot) {
		return floor === 1 ? Math.min(...this.building.rooms[this.gateHall].cells.map((cell) => this.apart(cell, foot))) : this.apart(start, foot);
	}
	/** Where the paths come together on the ground floor. */
	gateMiddle() {
		return this.centre;
	}
	/**
	* Gives the stairs up from a floor to the sector's paths: of all the ways to share them out, and with turns alone, of
	* all the images each could take, the one that leaves the corridors least tangled.
	*/
	dealStairs(floor, sites) {
		const { building } = this;
		const paths = [...sites.keys()].sort((x, y) => x - y);
		if (paths.length === 0 && this.topology.stairwells) return;
		const stairs = paths.map((path) => sites.get(path));
		const turns = this.mirrors.length === 0 ? range$2(0, building.motionCount - 1) : [0];
		const isDealt = ({ one, other }) => sites.has(one) && sites.has(other);
		const linked = this.linksOn(floor).filter(isDealt);
		const linkedAbove = floor + 1 === this.floors ? this.linksOn(floor + 1).filter(isDealt) : [];
		let best = null;
		const all = orders(stairs);
		this.request.effort.left -= Math.ceil(all.length * turns.length ** paths.length / 4);
		if (this.request.effort.left <= 0) throw new OutOfEffort();
		for (const order of all) for (let choice = 0; choice < turns.length ** paths.length; choice++) {
			const turned = order.map((site, i) => this.turned(site, turns[Math.floor(choice / turns.length ** i) % turns.length]));
			const score = this.tangleOf(floor, paths, turned, linked, linkedAbove) + 4 * this.request.rng();
			if (!best || score < best.score) best = {
				score,
				order: turned
			};
		}
		paths.forEach((path, i) => this.giveStair(path, floor, best.order[i]));
	}
	turned({ room, bottom, top, at }, motion) {
		const { building } = this;
		const image = (index) => {
			const { floor, cells } = building.rooms[index];
			return building.owner[floor][building.image(motion, cells[0])];
		};
		return motion === 0 ? {
			room,
			bottom,
			top,
			at
		} : {
			room: image(room),
			bottom: image(bottom),
			top: image(top),
			at: building.image(motion, at)
		};
	}
	/** The pairs of the sector's paths that something joins on a floor, with the motion from the second to the image that is joined. */
	linksOn(floor) {
		const pathOf = new Map(this.free.flatMap((path) => this.topology.paths[path].slice(1, -1).map((id) => [id, path])));
		const hung = this.hungOn(floor);
		/** What a place is, or is hung on: a path, and the motion to its image. */
		const ends = (id, from) => {
			const { own, motion } = this.locate(id);
			const path = pathOf.get(own);
			if (path !== void 0) return [{
				path,
				motion
			}];
			return hung.flatMap((other) => other.from === id && other.to !== from ? ends(other.to, id) : []);
		};
		return hung.flatMap(({ from, to }) => {
			const one = pathOf.get(from);
			return one === void 0 ? [] : ends(to, from).filter(({ path, motion }) => path !== one || motion !== 0).map(({ path, motion }) => ({
				one,
				other: path,
				motion
			}));
		});
	}
	/** How awkward the corridors of a floor would be: how many cross as straight lines, and how far apart linked paths are. */
	tangleOf(floor, paths, order, linked, linkedAbove) {
		const { lattice, building } = this;
		const lines = paths.map((path, i) => {
			const foot = order[i].at;
			if (floor > 1) return [building.rooms[this.stairsFor.get(`${path}/${floor - 1}`).top].cells[0], foot];
			const { cells } = building.rooms[this.gateHall];
			return [cells.reduce((least, cell) => this.apart(cell, foot) < this.apart(least, foot) ? cell : least), foot];
		});
		const turn = (p, q, r) => Math.sign((lattice.a(q) - lattice.a(p)) * (lattice.b(r) - lattice.b(p)) - (lattice.b(q) - lattice.b(p)) * (lattice.a(r) - lattice.a(p)));
		let sum = 0;
		const motions = this.mirrors.length === 0 ? range$2(0, building.motionCount - 1) : [0];
		lines.forEach(([p, q], i) => {
			for (let j = i; j < lines.length; j++) for (const motion of motions) {
				if (j === i && motion === 0) continue;
				const [r, s] = lines[j].map((cell) => building.image(motion, cell));
				if (turn(p, q, r) !== turn(p, q, s) && turn(r, s, p) !== turn(r, s, q)) sum += 6;
			}
		});
		const indexOf = new Map(paths.map((path, i) => [path, i]));
		for (const { one, other, motion } of linked) {
			const [here, there] = [lines[indexOf.get(one)], lines[indexOf.get(other)].map((cell) => building.image(motion, cell))];
			sum += Math.min(...here.flatMap((cell) => there.map((far) => this.apart(cell, far))));
			if (floor === 1 && this.groundOf(here[1]) !== this.groundOf(there[1])) sum += 100;
		}
		for (const { one, other, motion } of linkedAbove) sum += .7 * this.apart(order[indexOf.get(one)].at, building.image(motion, order[indexOf.get(other)].at));
		return sum;
	}
	/** Which part of the ground floor a cell is in, of those that the arms of the hall divide it into. */
	groundOf(cell) {
		const { walls: { hall }, lattice } = this;
		const [a, b] = [lattice.a(cell), lattice.b(cell)];
		this.arms ??= [
			[-1, 0],
			[1, 0],
			[0, -1],
			[0, 1]
		].filter(([x, y]) => hall.includes(lattice.at(4 * x, 4 * y)));
		const turn = (x, y) => (Exact.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI);
		return String(this.arms.filter(([x, y]) => turn(x, y) < turn(a, b)).length % this.arms.length);
	}
	arms;
	/** On the mirror line a corridor goes straight on, not in from one side. */
	endsOf(ones, others, cells) {
		const { lattice } = this;
		const straight = (group, other) => {
			const line = this.onSide(other, "line") ? group.filter((cell) => lattice.b(cell) === 0 && lattice.neighbours[cell].includes(other)) : [];
			return line.length > 0 ? line : group;
		};
		if (this.ray === null) return super.endsOf(ones, others, cells);
		if (cells.length > 0) return super.endsOf(straight(ones, cells[0]), others && straight(others, cells.at(-1)), cells);
		const pair = others.flatMap((other) => this.onSide(other, "line") ? straight(ones, other).filter((one) => lattice.b(one) === 0 && lattice.neighbours[one].includes(other)).map((one) => [one, other]) : []);
		return pair.length > 0 ? pair[0] : super.endsOf(ones, others, cells);
	}
};
/** Which side of the castle a cell is on: 0 before, 1 behind, 2 to the left, 3 to the right. */
function wallSide(a, b) {
	return Math.abs(a) >= Math.abs(b) ? a < 0 ? 0 : 1 : b < 0 ? 2 : 3;
}
/** Every order of a few things. */
function orders(things) {
	if (things.length < 2) return [things.slice()];
	return things.flatMap((thing, i) => orders([...things.slice(0, i), ...things.slice(i + 1)]).map((rest) => [thing, ...rest]));
}
// ../edsaperia/castle/src/floorplan/wayUnder.ts
/** The rooms it may leave from, the likeliest first. */
var FROM = [
	"cellar",
	"storeRoom",
	"crypt"
];
/** Half of what it takes of the earth, with its stone. */
var HALF$1 = .5;
/** How far apart it looks, and no longer than this under the castle: 24 m. */
var STEP$2 = .15;
var LONGEST = 12;
/** It goes on this far past the wall with nothing of the castle's in its way: past a moat, and to where it can come up. */
var ONWARD = 9;
/** It keeps this far from the middle of a gate, with its towers, its bridge and its road. */
var OFF_GATES = 8;
/** Which of the shortest it is, by the seed. */
var AMONG = 3;
/** `only` is a room that it is to leave from, if any. */
function findWayUnder(plan, only) {
	const { cuts } = plan.floors[0];
	const cells = planCellsOf(cuts);
	const below = new Set(plan.rooms.filter(({ floor }) => floor < 1).flatMap((room) => room.cells));
	const sunken = new Set((plan.underground?.sunkenHalls ?? []).flatMap(({ room }) => plan.rooms.find(({ id }) => id === room).cells));
	const castle = /* @__PURE__ */ new Set([...plan.rooms.flatMap((room) => room.cells), ...plan.floors.flatMap(({ solid }) => solid)]);
	const { angle, halfWidth } = plan.channel ?? {
		angle: 0,
		halfWidth: -1
	};
	const gates = plan.gates.map(({ edge: [p, q] }) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
	const wayFrom = (room, cell) => cells.get(cell).sides.flatMap(({ beyond, from, to, length }) => {
		if (beyond === void 0 || length < .99 || below.has(beyond) || plan.openings.some(({ floor, between }) => floor === 0 && between.includes(cell) && between.includes(beyond))) return [];
		const out = [(to[1] - from[1]) / length, -(to[0] - from[0]) / length];
		const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
		const isClear = (far) => [
			-.5,
			0,
			HALF$1
		].every((aside) => {
			const [x, y] = [middle[0] + out[0] * far - out[1] * aside, middle[1] + out[1] * far + out[0] * aside];
			if (Math.abs(y * Exact.cos(angle) - x * Exact.sin(angle)) < halfWidth + HALF$1) return false;
			const id = cellAt(cuts, cells, x, y);
			return id === void 0 || !below.has(id) && !sunken.has(id);
		});
		let clearAt = 0;
		for (let far = STEP$2; far < clearAt + ONWARD; far += STEP$2) {
			if (!isClear(far)) return [];
			if ([
				-.5,
				0,
				HALF$1
			].some((aside) => castle.has(cellAt(cuts, cells, middle[0] + out[0] * far - out[1] * aside, middle[1] + out[1] * far + out[0] * aside) ?? ""))) clearAt = far;
			if (clearAt > LONGEST) return [];
		}
		const mouth = [middle[0] + out[0] * (clearAt + ONWARD / 2), middle[1] + out[1] * (clearAt + ONWARD / 2)];
		if (gates.some(([x, y]) => Math.hypot(x - mouth[0], y - mouth[1]) < OFF_GATES)) return [];
		return [{
			room: room.id,
			cell,
			beyond,
			edge: [from, to],
			out,
			clearAt
		}];
	});
	for (const kind of FROM) {
		const ways = plan.rooms.filter((room) => room.kind === kind && room.floor === 0 && room.purpose === void 0 && (only === void 0 || room.id === only)).flatMap((room) => room.cells.flatMap((cell) => wayFrom(room, cell)));
		ways.sort((a, b) => a.clearAt - b.clearAt);
		if (ways.length > 0) return ways[Math.floor(createRng(plan.seed * 6151 + 5)() * Math.min(AMONG, ways.length))];
	}
	return null;
}
// ../edsaperia/castle/src/floorplan/dungeon.ts
var MOST_CELLS = 3;
/** The gaoler's room, from the ones there are. */
var GAOLERS = ["cellar", "storeRoom"];
/** A chamber up a tower keeps so many cells for the gaoler, and is no larger. */
var LEFT = 2;
var LARGEST$2 = 8;
var LOWEST_UP = 3;
/** Bedchambers begin on the first floor up. */
var LOWEST_BED = 2;
/** The least that an edge has to be for a way through it. */
var WIDE$2 = .99;
/** What makes one worth more than another. A long side shows more of a cell, and has fixed bars beside its door. */
var WORTH$4 = {
	cell: 2,
	longSide: 1,
	breach: 4,
	fromPassage: 6,
	wayUnder: 8,
	wall: 3,
	chance: 1,
	window: 3,
	near: 1,
	space: 4,
	square: 12,
	door: 3
};
/** The gaoler keeps so many long walls, for a table, the keys and a lamp. */
var WALLS = 3;
/** `isOwnRoom` for a captive who lives there. Where no chamber can be parted so, it is a dungeon after all. */
function withDungeon(plan, isOwnRoom = false) {
	const own = isOwnRoom ? ownRoom(plan) : void 0;
	if (own) return own;
	return below(plan) ?? upATower(plan) ?? plan;
}
var besideOf = ({ sides }) => sides.flatMap(({ beyond, from, to, length }) => beyond !== void 0 && length > WIDE$2 ? [{
	id: beyond,
	edge: [from, to],
	length
}] : []);
/** Which cell of which room is where on a floor. */
var ownersOn = (plan, floor) => new Map(plan.rooms.filter((room) => floor >= room.floor && floor < room.floor + room.floorsHigh).flatMap((room) => room.cells.map((cell) => [cell, room])));
function below(plan) {
	if (!plan.underground || plan.underground.lowest > 0) return void 0;
	const cells = planCellsOf(plan.floors[0].cuts);
	const rng = createRng(plan.seed * 4591 + 23);
	const ground = ownersOn(plan, 1);
	const sunken = new Set(plan.underground.sunkenHalls.flatMap(({ room }) => plan.rooms.find(({ id }) => id === room).cells));
	const { angle, halfWidth } = plan.channel ?? {
		angle: 0,
		halfWidth: -1e400
	};
	/** In a river or a gorge, or on its bank. */
	const isWet = (id) => [id, ...besideOf(cells.get(id)).map((one) => one.id)].some((one) => {
		const [x, y] = cells.get(one).centre;
		return Math.abs(y * Exact.cos(angle) - x * Exact.sin(angle)) < halfWidth;
	});
	const isWay = (floor, one, other) => plan.openings.some((way) => way.floor === floor && way.between.includes(one) && way.between.includes(other ?? ""));
	const passage = plan.underground.wayUnder?.room;
	const found = [];
	for (const room of plan.rooms) {
		if (!GAOLERS.includes(room.kind)) continue;
		const { floor } = room;
		const owners = ownersOn(plan, floor);
		const isEarth = (id) => ground.has(id) && !owners.has(id) && !(floor === 0 && sunken.has(id)) && !isWet(id);
		/** Another room against a cell that is still earth, the secret passage's cellar before any other: whoever is in there can break through to it. */
		const breachOf = (cell) => besideOf(cells.get(cell)).flatMap(({ id, edge }) => {
			const other = owners.get(id);
			return other && other !== room && other.kind !== "straightStair" ? [{
				room: other.id,
				from: id,
				cell,
				edge
			}] : [];
		}).sort((a, b) => Number(b.room === passage) - Number(a.room === passage))[0];
		const sites = room.cells.flatMap((from) => besideOf(cells.get(from)).filter(({ id }) => isEarth(id)).map(({ id, edge, length }) => {
			const breach = breachOf(id);
			return {
				from,
				cell: id,
				edge,
				breach,
				by: (length > 1.5 ? WORTH$4.longSide : 0) + (breach ? WORTH$4.breach : 0) + (breach && breach.room === passage ? WORTH$4.fromPassage : 0) + rng() * WORTH$4.chance
			};
		})).sort((a, b) => b.by - a.by);
		const own = new Set(room.cells);
		/** The cells of the room whose long walls those are that stay plain. */
		const wallsLeft = (cut) => room.cells.flatMap((from) => cells.get(from).sides.filter(({ beyond, length }) => length > 1.5 && !(beyond && own.has(beyond)) && !cut.has(`${from} ${beyond}`) && !isWay(floor, from, beyond))).length;
		const chosen = [];
		const cut = /* @__PURE__ */ new Set();
		for (const site of sites) {
			if (chosen.length === MOST_CELLS || chosen.some(({ cell }) => cell === site.cell)) continue;
			const key = `${site.from} ${site.cell}`;
			if (chosen.length > 0 && wallsLeft(/* @__PURE__ */ new Set([...cut, key])) < WALLS) continue;
			cut.add(key);
			chosen.push(site);
		}
		if (chosen.length === 0) continue;
		const walls = chosen.flatMap(({ breach }) => breach ? [breach] : []);
		let dug = made(plan, room, room.cells, chosen, walls[0] ?? null);
		let wayUnder = findWayUnder(dug);
		for (const breach of walls) {
			const own = floor === 0 ? findWayUnder(dug, breach.room) : null;
			if (!own) continue;
			dug = made(plan, room, room.cells, chosen, breach);
			wayUnder = own;
			break;
		}
		const worth = chosen.length * WORTH$4.cell + rng() * WORTH$4.chance + (dug.dungeon.breach ? WORTH$4.breach * 2 : 0) + (dug.dungeon.breach && dug.dungeon.breach.room === wayUnder?.room ? WORTH$4.fromPassage : 0) + (wayUnder ? WORTH$4.wayUnder : 0) + Math.min(WALLS, wallsLeft(cut)) * WORTH$4.wall;
		found.push({
			plan: {
				...dug,
				underground: {
					...dug.underground,
					wayUnder
				}
			},
			worth
		});
	}
	return found.sort((a, b) => b.worth - a.worth)[0]?.plan;
}
/** The corner of a chamber of the castle's own, as high as there is one, that nothing goes through. */
function upATower(plan) {
	const rng = createRng(plan.seed * 4591 + 29);
	const found = cornersFrom(plan, LOWEST_UP).map((one) => ({
		...one,
		by: one.room.floor * 10 + (one.isLong ? WORTH$4.longSide : 0) + rng()
	})).sort((a, b) => b.by - a.by)[0];
	return found && made(plan, found.room, found.left, [found.site], null);
}
/** The same, for whoever lives there: with a window, as few rooms from the gate as can be, and space before its door, in a chamber that is on the way to few others. */
function ownRoom(plan) {
	const rng = createRng(plan.seed * 4591 + 31);
	const cells = planCellsOf(plan.floors[0].cuts);
	const reached = withoutTheCrown(plan);
	const found = cornersFrom(plan, LOWEST_BED).map((one) => {
		const owners = ownersOn(plan, one.room.floor);
		const hasWindow = cells.get(one.site.cell).sides.some(({ beyond, length }) => length > WIDE$2 && (beyond === void 0 || !owners.has(beyond)));
		const doors = plan.openings.filter(({ floor, kind, between }) => floor === one.room.floor && kind !== "open" && between.some((cell) => one.room.cells.includes(cell))).length;
		const isSquare = ["tiltedSquare", "octagon"].includes(cells.get(one.site.cell).cell.shape);
		return {
			...one,
			by: (isSquare ? WORTH$4.square : 0) - (cells.get(one.site.cell).cell.shape === "octagon" ? WORTH$4.space : 0) + (hasWindow ? WORTH$4.window : 0) + (one.isLong ? WORTH$4.longSide : 0) + Math.min(2, one.left.length - LEFT) * WORTH$4.space - WORTH$4.door * doors - WORTH$4.near * reached.get(one.room.id) + rng() * WORTH$4.chance
		};
	}).sort((a, b) => b.by - a.by)[0];
	if (!found) return void 0;
	const own = made(plan, found.room, found.left, [found.site], null);
	const rooms = own.rooms.map((room) => room.purpose === "dungeon" ? {
		...room,
		purpose: "nursery"
	} : room.purpose === "dungeon cell" ? {
		...room,
		purpose: "own room"
	} : room);
	return {
		...own,
		rooms,
		dungeon: {
			...own.dungeon,
			isOwnRoom: true
		}
	};
}
/** Each corner of a chamber on some floor or above it that nothing goes through, and that leaves the rest of it in one piece. */
function cornersFrom(plan, lowest) {
	const cells = planCellsOf(plan.floors[0].cuts);
	const listed = new Set([...plan.arches, ...plan.channel?.bridges ?? []].flatMap(({ rooms }) => rooms));
	const reached = withoutTheCrown(plan);
	return plan.rooms.filter(({ id, kind, floor, floorsHigh, cells: own, place, connection, purpose }) => reached.has(id) && kind === "chamber" && floor >= lowest && floorsHigh === 1 && own.length > LEFT && own.length <= LARGEST$2 && !place && !connection && !purpose && !listed.has(id)).flatMap((room) => {
		const own = new Set(room.cells);
		const used = /* @__PURE__ */ new Set([
			...plan.openings.filter(({ floor, kind }) => floor === room.floor && kind !== "open").flatMap(({ between }) => between),
			...plan.stairs.flatMap(({ bottom, top }) => [bottom, top]).filter(({ floor }) => floor === room.floor).map(({ cell }) => cell),
			...plan.walkways.flatMap(({ doors }) => doors).filter(({ floor }) => floor === room.floor).flatMap(({ between }) => between)
		]);
		return room.cells.flatMap((cell) => {
			const left = room.cells.filter((one) => one !== cell);
			if (used.has(cell) || !isJoined(left, cells)) return [];
			return besideOf(cells.get(cell)).filter(({ id }) => own.has(id)).map(({ id }) => {
				const { edge, length } = besideOf(cells.get(id)).find((one) => one.id === cell);
				return {
					room,
					left,
					site: {
						from: id,
						cell,
						edge
					},
					isLong: length > 1.5
				};
			});
		});
	});
}
/** The rooms that can be come to from the gate without going through the crown's, and after how many others. */
function withoutTheCrown(plan) {
	const at = new Map(plan.rooms.flatMap((room) => Array.from({ length: room.floorsHigh }, (_, i) => room.cells.map((cell) => [`${room.floor + i} ${cell}`, room])).flat()));
	const joined = [...plan.openings.map(({ floor, between }) => between.map((cell) => at.get(`${floor} ${cell}`))), ...plan.stairs.map(({ bottom, top }) => [bottom, top].map(({ floor, cell }) => at.get(`${floor} ${cell}`)))];
	const next = /* @__PURE__ */ new Map();
	for (const [a, b] of joined) {
		if (!a || !b || a === b || a.kind === "topRoom" || b.kind === "topRoom") continue;
		next.set(a.id, [...next.get(a.id) ?? [], b.id]).set(b.id, [...next.get(b.id) ?? [], a.id]);
	}
	const seen = new Map(plan.rooms.filter(({ kind }) => kind === "gateHall").map(({ id }) => [id, 0]));
	for (const [here, after] of seen) for (const there of next.get(here) ?? []) if (!seen.has(there)) seen.set(there, after + 1);
	return seen;
}
function isJoined(own, cells) {
	const within = new Set(own);
	const seen = /* @__PURE__ */ new Set([own[0]]);
	for (const here of seen) for (const { id } of besideOf(cells.get(here))) if (within.has(id)) seen.add(id);
	return seen.size === own.length;
}
function made(plan, gaoler, own, sites, breach) {
	const cells = sites.map(({ from, cell, edge }, i) => ({
		room: `cell-${i + 1}`,
		cell,
		from,
		edge
	}));
	const taken = new Set(sites.map(({ cell }) => cell));
	const cellRooms = cells.map(({ room, cell }) => ({
		id: room,
		kind: gaoler.kind,
		floor: gaoler.floor,
		floorsHigh: 1,
		openToSky: false,
		cells: [cell],
		place: null,
		connection: null,
		purpose: "dungeon cell"
	}));
	return {
		...plan,
		rooms: [...plan.rooms.map((room) => room.id === gaoler.id ? {
			...room,
			cells: own,
			purpose: "dungeon"
		} : room), ...cellRooms],
		openings: plan.openings.filter(({ floor, kind, between }) => floor !== gaoler.floor || kind !== "open" || !between.some((cell) => taken.has(cell))),
		dungeon: {
			room: gaoler.id,
			floor: gaoler.floor,
			cells,
			breach
		}
	};
}
// ../edsaperia/castle/src/floorplan/strongroom.ts
var KINDS = /* @__PURE__ */ new Set([
	"chamber",
	"storeRoom",
	"cellar"
]);
/** Its door is met by whoever walks by: not in the open, nor where nobody stops. */
var NOT_BEFORE = /* @__PURE__ */ new Set([
	"courtyard",
	"cloister",
	"stairTower",
	"straightStair",
	"bridge",
	"wallWalk",
	"topRoom"
]);
/** Of so many cells: a stand, and chests round it. */
var [SMALLEST$1, LARGEST$1] = [2, 6];
var HIGHEST$1 = 2;
/** What makes one worth more: each floor lower, that its door is where somebody walks, that it is a wide one, each cell less than the largest, each outside wall less, and to be near the stairwell with the clock that opens it, by the unit. */
var WORTH$3 = {
	lower: 12,
	walkedBy: 8,
	wide: 7,
	cell: 1,
	wall: .7,
	near: .35,
	chance: 1
};
function withStrongroom(plan) {
	const own = plan.recipe.strongroom === "none" || plan.recipe.strongroom === "mill" ? void 0 : findStrongroom(plan);
	return own ? {
		...plan,
		rooms: plan.rooms.map((room) => room.id === own.room ? {
			...room,
			purpose: "strongroom"
		} : room),
		strongroom: own
	} : plan;
}
function findStrongroom(plan) {
	const cells = planCellsOf(plan.floors[0].cuts);
	const rng = createRng(plan.seed * 5381 + 407);
	const ownerAt = new Map(plan.rooms.flatMap((room) => Array.from({ length: room.floorsHigh }, (_, i) => room.cells.map((cell) => [`${room.floor + i} ${cell}`, room])).flat()));
	const waysOf = /* @__PURE__ */ new Map();
	for (const way of plan.openings) {
		const [one, other] = way.between.map((cell) => ownerAt.get(`${way.floor} ${cell}`));
		if (!one || !other || one === other) continue;
		for (const { id } of [one, other]) waysOf.set(id, [...waysOf.get(id) ?? [], way]);
	}
	const joined = joinedTo(plan, ownerAt);
	const spoken = /* @__PURE__ */ new Set([
		...plan.stairs.flatMap(({ bottom, top }) => [bottom, top]).map(({ floor, cell }) => ownerAt.get(`${floor} ${cell}`)?.id),
		...plan.walkways.flatMap(({ doors }) => doors).flatMap(({ floor, between }) => between.map((cell) => ownerAt.get(`${floor} ${cell}`)?.id)),
		...plan.gates.map(({ floor, cell }) => ownerAt.get(`${floor} ${cell}`)?.id),
		...[...plan.arches, ...plan.channel?.bridges ?? []].flatMap(({ rooms }) => rooms),
		...(plan.recipe.strongroom === "family" ? plan.underground?.sunkenHalls ?? [] : []).map(({ room }) => room),
		plan.dungeon?.room,
		plan.dungeon?.breach?.room,
		plan.underground?.wayUnder?.room
	]);
	const walked = new Set(plan.routes.flat().map(({ floor, cell }) => ownerAt.get(`${floor} ${cell}`)?.id));
	const well = plan.recipe.strongroom === "clock" ? plan.stairwells.find(({ isMagic }) => !isMagic) : void 0;
	const middle = well && cells.get(well.cells[4])?.centre;
	return plan.rooms.flatMap((room) => {
		const { id, kind, floor, floorsHigh, cells: own, openToSky, place, connection, purpose } = room;
		if (!KINDS.has(kind) || floor > HIGHEST$1 || floorsHigh > 1 || openToSky || place || connection || purpose || own.length < SMALLEST$1 || own.length > LARGEST$1 || spoken.has(id) || walked.has(id)) return [];
		const ways = waysOf.get(id) ?? [];
		if (ways.length !== 1 || ways[0].kind !== "doorway" || ways[0].floor !== floor) return [];
		const [way] = ways;
		const [inside, outside] = own.includes(way.between[0]) ? way.between : [way.between[1], way.between[0]];
		const before = ownerAt.get(`${floor} ${outside}`);
		if (NOT_BEFORE.has(before.kind) || !joined.has(before.id)) return [];
		const within = new Set(own);
		const walls = own.flatMap((cell) => cells.get(cell).sides).filter(({ beyond }) => !beyond || !within.has(beyond) && !ownerAt.has(`${floor} ${beyond}`)).length;
		const [x, y] = cells.get(outside).centre;
		const far = middle ? Math.hypot(x - middle[0], y - middle[1]) : 0;
		return [{
			worth: -floor * WORTH$3.lower + (walked.has(before.id) ? WORTH$3.walkedBy : 0) + (Math.hypot(way.edge[0][0] - way.edge[1][0], way.edge[0][1] - way.edge[1][1]) > 1.5 ? WORTH$3.wide : 0) + (LARGEST$1 - own.length) * WORTH$3.cell - walls * WORTH$3.wall - far * WORTH$3.near + rng() * WORTH$3.chance,
			own: {
				room: id,
				floor,
				before: before.id,
				between: [inside, outside],
				edge: way.edge
			}
		}];
	}).sort((a, b) => b.worth - a.worth)[0]?.own;
}
/** The rooms that can be come to from the gate without going through the crown's. */
function joinedTo(plan, ownerAt) {
	const pairs = [...plan.openings.map(({ floor, between }) => between.map((cell) => ownerAt.get(`${floor} ${cell}`))), ...plan.stairs.map(({ bottom, top }) => [bottom, top].map(({ floor, cell }) => ownerAt.get(`${floor} ${cell}`)))];
	const next = /* @__PURE__ */ new Map();
	for (const [a, b] of pairs) {
		if (!a || !b || a === b || a.kind === "topRoom" || b.kind === "topRoom") continue;
		next.set(a.id, [...next.get(a.id) ?? [], b.id]).set(b.id, [...next.get(b.id) ?? [], a.id]);
	}
	const seen = new Set(plan.rooms.filter(({ kind }) => kind === "gateHall").map(({ id }) => id));
	for (const here of seen) for (const there of next.get(here) ?? []) seen.add(there);
	return seen;
}
// ../edsaperia/castle/src/floorplan/onFoot.ts
/** A spiral's flight is walked round: so much for each storey, besides how far apart its ends are. */
var STOREY = 4;
function onFoot(plan, more = []) {
	const cells = planCellsOf(plan.floors[0].cuts);
	const rooms = new Map(plan.rooms.map((room) => [room.id, room]));
	const joins = /* @__PURE__ */ new Map();
	const join = (a, b, long) => {
		for (const [from, to] of [[a, b], [b, a]]) joins.set(from, [...joins.get(from) ?? [], {
			to,
			long
		}]);
	};
	const apart = (a, b) => distance(cells.get(a).centre, cells.get(b).centre);
	for (const { floor, between: [a, b] } of plan.openings) join(`${floor} ${a}`, `${floor} ${b}`, apart(a, b));
	for (const { bottom, top } of plan.stairs) join(`${bottom.floor} ${bottom.cell}`, `${top.floor} ${top.cell}`, STOREY + apart(bottom.cell, top.cell));
	for (const { doors } of plan.walkways) doors.forEach(({ floor, between: [a] }, i) => {
		for (const { floor: on, between: [b] } of doors.slice(i + 1)) join(`${floor} ${a}`, `${on} ${b}`, (on === floor ? 0 : STOREY) + apart(a, b));
	});
	for (const [a, b, long] of more) join(a, b, long);
	return {
		cellsOf: (id) => {
			const room = rooms.get(id);
			return room ? room.cells.map((cell) => `${room.floor} ${cell}`) : [];
		},
		far(from, shut = /* @__PURE__ */ new Set()) {
			const far = new Map(from.map((cell) => [cell, 0]));
			const open = new Set(from);
			while (open.size) {
				let here = "";
				for (const one of open) if (here === "" || far.get(one) < far.get(here)) here = one;
				open.delete(here);
				for (const { to, long } of joins.get(here) ?? []) {
					const by = far.get(here) + long;
					if (shut.has(to) || by >= (far.get(to) ?? 1e400)) continue;
					far.set(to, by);
					open.add(to);
				}
			}
			return far;
		},
		way(from, to, shut = /* @__PURE__ */ new Set()) {
			const far = new Map(from.map((cell) => [cell, 0]));
			const before = /* @__PURE__ */ new Map();
			const open = new Set(from);
			while (open.size) {
				let here = "";
				for (const one of open) if (here === "" || far.get(one) < far.get(here)) here = one;
				open.delete(here);
				if (to.has(here)) {
					const way = [here];
					for (let at = before.get(here); at !== void 0; at = before.get(at)) way.unshift(at);
					return {
						long: far.get(here),
						cells: way
					};
				}
				for (const { to: there, long } of joins.get(here) ?? []) {
					const by = far.get(here) + long;
					if (shut.has(there) && !to.has(there) || by >= (far.get(there) ?? 1e400)) continue;
					far.set(there, by);
					before.set(there, here);
					open.add(there);
				}
			}
		}
	};
}
/** Half the side of a light well's opening, which is square to its cell: 1.8 m across. */
var WELL_HALF = .45;
/** From the middle of one to the middle of the next: at least 8 m, so that they don't crowd a court. */
var WELLS_APART = 4;
/** How much there is, for one floor below ground and for two. */
var MOST$3 = {
	1: {
		sunkenHalls: 1,
		parts: 2,
		wells: 2,
		dips: 1,
		deeper: 0
	},
	2: {
		sunkenHalls: 2,
		parts: 3,
		wells: 3,
		dips: 1,
		deeper: 2
	}
};
/** So many ways of digging one part are tried before it is given up. */
var TRIED$1 = 40;
/** Sizes in cells: the least and the most. A cell is about 12 m². */
var CELLS = {
	crypt: [4, 10],
	cellar: [4, 7],
	storeRoom: [2, 3],
	passage: [3, 7],
	dip: [3, 13],
	sunkenFloor: 4
};
/** What is left of a chamber that gives up a corner for a stair. With `usual` rooms there are smaller ones. */
var LEFT_OF_CHAMBER = 3;
/** How many cells a room that a route walks through keeps. */
var LEFT_OF_WAY_ROOM = 4;
/** And of a court that has a house for one: 100 m². */
var LEFT_OF_COURT = 9;
/** Where the mill's water stands: so many cells at the foot of its stair, which begins near the mill's room, in grid units, or where there is no space near, no further than the furthest. */
var WET = {
	cells: 2,
	near: 14,
	furthest: 25
};
/** The strongroom behind it: a stand, and chests round it. */
var VAULT = {
	least: 2,
	most: 4
};
/** A sunken hall has at least so many walls to the open, for its high windows. */
var LIT_WALLS = 2;
function digUnderground(plan, { keptRoutes = [] } = {}) {
	return plan.recipe.floorsBelow === 0 ? plan : new Digger(plan, new Set(keptRoutes)).dig();
}
var Digger = class {
	plan;
	kept;
	cells;
	beside = /* @__PURE__ */ new Map();
	byPlace = /* @__PURE__ */ new Map();
	rng;
	/** What takes a thing to each of its images. Where no whole set has a place, one is dug by itself, and this is only the first. */
	motions;
	/** Cells where nobody digs: over a river or a gorge, and next to it. */
	banks = /* @__PURE__ */ new Set();
	solid = /* @__PURE__ */ new Set();
	overhead = /* @__PURE__ */ new Set();
	/** Who has each cell of each floor. */
	at = /* @__PURE__ */ new Map();
	rooms;
	openings;
	stairs;
	routes;
	sunken = [];
	wells = [];
	dips = /* @__PURE__ */ new Set();
	/** The one room that a stair is dug in although it is for something. */
	sinksIn;
	constructor(plan, kept) {
		this.plan = plan;
		this.kept = kept;
		this.cells = planCellsOf(plan.floors[0].cuts);
		this.rng = createRng(plan.seed * 7877 + 11);
		const { symmetry, symmetryDegree } = plan.recipe;
		this.motions = symmetryDegree === "full" || symmetryDegree === "nearly" ? MOTIONS[symmetry] : MOTIONS.none;
		for (const { id, centre, sides } of this.cells.values()) {
			this.byPlace.set(placeKey(centre), id);
			this.beside.set(id, sides.flatMap(({ beyond, from, to, length }) => beyond !== void 0 && length > .99 ? [{
				id: beyond,
				edge: [from, to]
			}] : []));
		}
		for (const { floor, solid } of plan.floors) if (floor === 1) for (const cell of solid) this.solid.add(cell);
		else for (const cell of solid) this.overhead.add(cell);
		for (const room of plan.rooms) if (room.floor > 1 || room.floorsHigh > 1) for (const cell of room.cells) this.overhead.add(cell);
		for (const cell of plan.channel ? this.overChannel() : []) for (const one of [cell, ...this.cells.get(cell).sides.map(({ beyond }) => beyond)]) if (one !== void 0) this.banks.add(one);
		this.rooms = plan.rooms.slice();
		this.openings = plan.openings.slice();
		this.stairs = plan.stairs.slice();
		this.routes = plan.routes.slice();
		this.findOwners();
	}
	/** Whether a stair down can take two cells of a large room that keeps what it is for: none that is `busy`, none with a door, and what is left hangs together. */
	canSinkIn(room, { before, head, foot, after }, busy) {
		const left = room.cells.filter((cell) => cell !== head && cell !== foot);
		return [
			before,
			head,
			foot
		].every((cell) => room.cells.includes(cell)) && [head, foot].every((cell) => this.isSquare(cell) && !busy.has(cell) && this.waysThrough(1, cell).length === 0) && [
			head,
			foot,
			after
		].every((cell) => this.isFree(0, cell)) && this.isConnected(left) && left.length >= LEFT_OF_WAY_ROOM && !this.routes.some((route) => route.some(({ floor, cell }) => floor === 1 && (cell === head || cell === foot)));
	}
	/** Whether its head is come to from a door of the room, past what stands in it. */
	isComeTo(room, { before, head, foot }, busy) {
		const free = new Set(room.cells.filter((cell) => cell !== head && cell !== foot && !busy.has(cell)));
		const seen = /* @__PURE__ */ new Set([before]);
		for (const here of seen) for (const { id } of this.beside.get(here)) if (free.has(id)) seen.add(id);
		return [...seen].some((cell) => this.waysThrough(1, cell).length > 0);
	}
	digBy(by, busy, hidesVault) {
		this.motions = MOTIONS.none;
		const own = new Set(by.cells);
		const far = (cell) => Math.min(...by.cells.map((one) => Math.hypot(this.cells.get(one).centre[0] - this.cells.get(cell).centre[0], this.cells.get(one).centre[1] - this.cells.get(cell).centre[1])));
		const inside = by.cells.flatMap((head) => this.beside.get(head).flatMap(({ id: before }) => {
			const foot = this.onFrom(before, head);
			const after = foot && this.onFrom(head, foot);
			const shaft = foot && after ? {
				before,
				head,
				foot,
				after
			} : void 0;
			return shaft && this.canSinkIn(by, shaft, busy) ? [shaft] : [];
		}));
		const all = this.shaftsFrom(1).filter(({ before, head }) => far(before) < WET.furthest && this.in(1, head).cells.length > 2);
		const [near, off] = [true, false].map((isNear) => all.filter(({ before }) => far(before) < WET.near === isNear).sort((a, b) => Number(own.has(b.before)) - Number(own.has(a.before)) || far(a.before) - far(b.before)));
		const [open, behind] = [true, false].map((isOpen) => inside.filter((shaft) => this.isComeTo(by, shaft, busy) === isOpen));
		const { plan } = this;
		const walk = onFoot(plan);
		const cellsOf = (kind) => plan.rooms.filter((room) => room.kind === kind).flatMap(({ id }) => walk.cellsOf(id));
		const come = walk.far(cellsOf("gateHall"), /* @__PURE__ */ new Set([...cellsOf("topRoom"), ...plan.walkways.filter(({ kind }) => kind === "outsideStair").flatMap(({ sides }) => sides.map(({ cell }) => `1 ${cell}`))]));
		const shafts = [
			...open,
			...near,
			...behind,
			...off
		].filter(({ before }) => come.has(`1 ${before}`) && !(own.has(before) && busy.has(before)));
		this.sinksIn = by.id;
		for (const shaft of shafts) {
			const taken = [shaft.head, shaft.foot];
			const on = hidesVault ? this.onFrom(shaft.foot, shaft.after) : void 0;
			const cells = this.grow(on !== void 0 && this.isFree(0, on) ? [shaft.after, on] : shaft.after, WET.cells, (cell) => !taken.includes(cell) && this.isFree(0, cell));
			if (cells.length < WET.cells) continue;
			const vault = hidesVault ? this.vaultBehind(shaft, cells) : void 0;
			if (hidesVault && !vault) continue;
			const rooms = [{
				kind: "cellar",
				cells
			}, ...vault ? [{
				kind: "storeRoom",
				cells: vault.cells
			}] : []];
			if (!this.forImages((image) => this.put({
				floor: 0,
				shafts: [shaft],
				rooms,
				doors: vault ? [vault.door] : []
			}, image))) continue;
			const strong = vault && this.in(0, vault.door[1]);
			const { underground } = this.plan;
			const wetCellar = {
				stair: this.in(0, shaft.foot).id,
				room: this.in(0, shaft.after).id,
				from: shaft.before,
				edge: this.edgeOf(shaft.head, shaft.foot)
			};
			return {
				...this.plan,
				wetCellar,
				...strong && { strongroom: {
					room: strong.id,
					floor: 0,
					before: wetCellar.room,
					between: [vault.door[1], vault.door[0]],
					edge: this.edgeOf(...vault.door)
				} },
				rooms: strong ? this.rooms.map((room) => room === strong ? {
					...room,
					purpose: "strongroom"
				} : room) : this.rooms,
				openings: this.openings,
				stairs: this.stairs,
				routes: this.routes,
				underground: {
					sunkenHalls: [],
					lightWells: [],
					dips: [],
					wayUnder: null,
					...underground,
					lowest: Math.min(0, underground?.lowest ?? 0)
				}
			};
		}
		return this.plan;
	}
	/** Where a small room can lie behind a wet cellar: its cells, and the door to it from the cellar. As far from the stair as can be, and its door first where one coming down looks straight at it. */
	vaultBehind({ head, foot, after }, wet) {
		const taken = /* @__PURE__ */ new Set([
			head,
			foot,
			...wet
		]);
		const isFree = (cell) => !taken.has(cell) && this.isFree(0, cell);
		let [last, ahead] = [after, this.onFrom(foot, after)];
		while (ahead !== void 0 && wet.includes(ahead)) [last, ahead] = [ahead, this.onFrom(last, ahead)];
		const far = (cell) => Math.hypot(this.cells.get(cell).centre[0] - this.cells.get(foot).centre[0], this.cells.get(cell).centre[1] - this.cells.get(foot).centre[1]);
		const doors = wet.flatMap((cell) => this.beside.get(cell).filter(({ id }) => isFree(id)).map(({ id }) => [cell, id])).sort(([, a], [, b]) => Number(b === ahead) - Number(a === ahead) || far(b) - far(a));
		for (const door of doors) {
			const cells = this.grow(door[1], VAULT.most, isFree);
			if (cells.length >= VAULT.least) return {
				cells,
				door
			};
		}
	}
	dig() {
		const most = MOST$3[this.plan.recipe.floorsBelow];
		this.withImagesOrAlone(() => {
			this.sendRouteDown(most.dips);
			return this.dips.size > 0;
		});
		this.withImagesOrAlone(() => {
			this.sinkHalls(most.sunkenHalls);
			return this.sunken.length > 0;
		});
		if ((this.withImagesOrAlone(() => this.digParts(0, most.parts, () => this.shaftsFrom(1)) > 0) || this.withImagesOrAlone(() => this.digParts(0, 1, () => this.shaftsFrom(1, false, "courtyard")) > 0)) && most.deeper > 0) this.withImagesOrAlone(() => this.digParts(-1, most.deeper, () => this.shaftsFrom(0)) > 0);
		this.withImagesOrAlone(() => {
			this.openWells(most.wells);
			return this.wells.length > 0;
		});
		const lowest = Math.min(1, ...this.rooms.map(({ floor }) => floor));
		const dug = {
			...this.plan,
			rooms: this.rooms,
			openings: this.openings,
			stairs: this.stairs,
			routes: this.routes,
			underground: {
				lowest,
				sunkenHalls: this.sunken,
				lightWells: this.wells,
				dips: [...this.dips].sort((a, b) => a - b),
				wayUnder: null
			}
		};
		return {
			...dug,
			underground: {
				...dug.underground,
				wayUnder: findWayUnder(dug)
			}
		};
	}
	findOwners() {
		this.at = new Map(this.rooms.flatMap((room) => Array.from({ length: room.floorsHigh }, (_, i) => room.cells.map((cell) => [`${room.floor + i} ${cell}`, room])).flat()));
	}
	in(floor, cell) {
		return cell === void 0 ? void 0 : this.at.get(`${floor} ${cell}`);
	}
	overChannel() {
		const { angle, halfWidth } = this.plan.channel;
		return [...this.cells.values()].filter(({ centre: [x, y] }) => Math.abs(y * Exact.cos(angle) - x * Exact.sin(angle)) < halfWidth).map(({ id }) => id);
	}
	/** Whether there is earth to dig here: under a room or a court, never under the curtain wall or beside a river or a gorge. */
	isFree(floor, cell) {
		return this.in(1, cell) !== void 0 && !this.banks.has(cell) && !this.in(floor, cell) && !(floor === 0 && this.isSunken(cell));
	}
	isSunken(cell) {
		return this.sunken.some(({ room }) => this.in(1, cell)?.id === room);
	}
	isNextTo(one, other) {
		return this.beside.get(one).some(({ id }) => id === other);
	}
	edgeOf(one, other) {
		return this.beside.get(one).find(({ id }) => id === other).edge;
	}
	/** The cell straight on from one to the next, if there is a way through its edge. */
	onFrom(one, next) {
		const [[ax, ay], [bx, by]] = [this.cells.get(one).centre, this.cells.get(next).centre];
		const on = this.byPlace.get(placeKey([2 * bx - ax, 2 * by - ay]));
		return on !== void 0 && this.isNextTo(next, on) ? on : void 0;
	}
	isConnected(cells) {
		return cells.length === 0 || this.spread(cells[0], new Set(cells)).size === cells.length;
	}
	spread(start, within) {
		const seen = /* @__PURE__ */ new Set([start]);
		for (const here of seen) for (const { id } of this.beside.get(here)) if (within.has(id)) seen.add(id);
		return seen;
	}
	shuffled(all) {
		return all.map((one) => ({
			one,
			by: this.rng()
		})).sort((a, b) => a.by - b.by).map(({ one }) => one);
	}
	between([least, most]) {
		return least + Math.floor(this.rng() * (most - least + 1));
	}
	imageOf({ aa, ab, ba, bb }, id) {
		const [u, v] = id.split(":")[1].split(",").map(Number);
		const [a, b] = [(u + v) / 2, (v - u) / 2];
		const [c, d] = [aa * a + ab * b, ba * a + bb * b];
		return `${(c - d) % 2 === 0 ? "main" : "gap"}:${c - d},${c + d}`;
	}
	/** Digs a kind of thing with all its images, as the castle's symmetry has them; or, if nowhere has space for them all, without. */
	withImagesOrAlone(dig) {
		if (dig()) return true;
		if (this.motions.length === 1) return false;
		const { motions } = this;
		this.motions = MOTIONS.none;
		const isDug = dig();
		this.motions = motions;
		return isDug;
	}
	/** Does something for a castle's part and for each of its images, or for none of them if one can't be had. */
	forImages(put, isGood = () => true) {
		const before = {
			rooms: this.rooms,
			openings: this.openings,
			stairs: this.stairs,
			routes: this.routes,
			sunken: this.sunken,
			wells: this.wells,
			dips: new Set(this.dips)
		};
		if (this.motions.every((motion) => put((cell) => this.imageOf(motion, cell))) && isGood()) return true;
		Object.assign(this, before);
		this.findOwners();
		return false;
	}
	add(kind, floor, cells, more = {}) {
		let number = 1;
		while (this.rooms.some(({ id }) => id === `${kind}-${number}`)) number++;
		const room = {
			id: `${kind}-${number}`,
			kind,
			floor,
			floorsHigh: 1,
			openToSky: false,
			cells,
			place: null,
			connection: null,
			...more
		};
		this.rooms = [...this.rooms, room];
		for (let i = 0; i < room.floorsHigh; i++) for (const cell of cells) this.at.set(`${floor + i} ${cell}`, room);
		return room;
	}
	replace(room, by) {
		this.rooms = this.rooms.flatMap((one) => one === room ? by : [one]);
		for (let i = 0; i < room.floorsHigh; i++) for (const cell of room.cells) this.at.delete(`${room.floor + i} ${cell}`);
		for (const one of by) for (let i = 0; i < one.floorsHigh; i++) for (const cell of one.cells) this.at.set(`${one.floor + i} ${cell}`, one);
	}
	open(floor, kind, one, other) {
		this.openings = [...this.openings, {
			floor,
			kind,
			between: [one, other],
			edge: this.edgeOf(one, other)
		}];
	}
	waysThrough(floor, cell) {
		return this.openings.filter((one) => one.floor === floor && one.kind !== "open" && one.between.includes(cell));
	}
	/** Whether a stair down could start here. On the ground floor it takes a corner of a chamber, or the whole of a small one, or for a route a stretch of its corridor. */
	canSink(upper, { before, head, foot, after }, isRoute = false) {
		const [from, own] = [this.in(upper, before), this.in(upper, head)];
		if (upper === 1 && this.isBehindOutsideStair(before, head)) return false;
		if (own && own.id === this.sinksIn) return true;
		if (!from || !this.isSquare(head) || !this.isSquare(foot) || ![
			head,
			foot,
			after
		].every((cell) => this.isFree(upper - 1, cell))) return false;
		if (upper < 1) return [
			"corridor",
			"cellar",
			"crypt"
		].includes(from.kind) && from.connection === null && [head, foot].every((cell) => this.isFree(upper, cell));
		if (!own || own.floorsHigh > 1 || own.place !== null || own.purpose !== void 0) return false;
		const ways = [head, foot].flatMap((cell) => this.waysThrough(upper, cell));
		if (own.kind === "corridor") {
			const nextTo = (cell) => this.openings.filter(({ floor, between }) => floor === upper && between.includes(cell)).map(({ between: [one, other] }) => one === cell ? other : one);
			const on = nextTo(foot).filter((cell) => cell !== head);
			const isAlong = on.length <= 1 && on.every((cell) => ["corridor", "gateHall"].includes(this.in(upper, cell).kind) || isWayThrough(this.in(upper, cell))) && nextTo(head).every((cell) => cell === before || cell === foot);
			return isRoute && own.connection !== null && isSameWay(own.connection, this.in(upper, foot)?.connection ?? null) && isAlong;
		}
		if (own.kind === "courtyard") return !isRoute && from === own && this.in(upper, foot) === own && ways.length === 0 && this.hasSpaceForHouse(own, [head, foot]);
		if (own.kind !== "chamber" || this.in(upper, foot) !== own) return false;
		if (own.connection !== null && own !== from) return false;
		if (isRoute) {
			if (!["corridor", "gateHall"].includes(from.kind) && !isWayThrough(from)) return false;
		} else if (![
			"corridor",
			"greatHall",
			"chamber",
			"courtyard"
		].includes(from.kind) || this.routes.some((route) => route.some(({ floor, cell }) => floor === upper && (cell === head || cell === foot)))) return false;
		if (this.sunken.some(({ room }) => room === from.id || room === own.id)) return false;
		const left = own.cells.filter((cell) => cell !== head && cell !== foot);
		if (left.length === 0) return ways.length === 1 && ways[0].between.includes(before) && ways[0].between.includes(head);
		return ways.length === 0 && this.isConnected(left) && left.length >= (this.plan.recipe.roomSizes === "usual" ? 1 : isWayThrough(own) ? LEFT_OF_WAY_ROOM : LEFT_OF_CHAMBER);
	}
	/** Whether a small house for a stair can stand on two cells of a court, under no balcony, with room left to go all round the rest. */
	hasSpaceForHouse(court, own) {
		const left = court.cells.filter((cell) => !own.includes(cell));
		const carried = new Set(this.plan.walkways.flatMap(({ sides }) => sides.map(({ cell }) => cell)));
		return own.every((cell) => this.isUnderSky(cell) && !carried.has(cell) && !this.isByOutsideStair(cell) && !this.wells.some((well) => well.cell === cell)) && left.length >= LEFT_OF_COURT && this.spreadOpen(1, left[0], new Set(left)).size === left.length && !this.routes.some((route) => route.some(({ floor, cell }) => floor === 1 && own.includes(cell)));
	}
	/** Whether a stair up a wall of a court stands in a cell or next to it. */
	isByOutsideStair(cell) {
		const stairs = new Set(this.plan.walkways.filter(({ kind }) => kind === "outsideStair").flatMap(({ sides }) => sides.map((side) => side.cell)));
		return stairs.has(cell) || this.beside.get(cell).some(({ id }) => stairs.has(id));
	}
	/** Whether a stair up a wall of a court stands against the wall between two cells: solid from the ground up, it would shut a door there. */
	isBehindOutsideStair(one, other) {
		const middleOf = ([[ax, ay], [bx, by]]) => [(ax + bx) / 2, (ay + by) / 2];
		const [x, y] = middleOf(this.edgeOf(one, other));
		return this.plan.walkways.some(({ kind, sides }) => kind === "outsideStair" && sides.some(({ edge }) => {
			const [u, v] = middleOf(edge);
			return Math.hypot(u - x, v - y) < .001;
		}));
	}
	isSquare(cell) {
		return this.cells.get(cell).cell.shape === "tiltedSquare";
	}
	/** Every place for a stair down from a floor. */
	shaftsFrom(upper, isRoute = false, from = "chamber") {
		return (upper === 1 ? this.rooms.filter(({ kind, floor }) => kind === from && floor === 1).flatMap(({ cells }) => cells) : [...this.cells.keys()].filter((cell) => this.isFree(upper, cell))).flatMap((head) => this.beside.get(head).flatMap(({ id: before }) => {
			const foot = this.onFrom(before, head);
			const after = foot && this.onFrom(head, foot);
			const shaft = foot && after ? {
				before,
				head,
				foot,
				after
			} : void 0;
			return shaft && this.canSink(upper, shaft, isRoute) ? [shaft] : [];
		}));
	}
	/** Digs one part, if all of its earth is still there. */
	put({ floor, shafts, rooms, doors, route }, image) {
		const own = shafts.map(({ before, head, foot, after }) => ({
			before: image(before),
			head: image(head),
			foot: image(foot),
			after: image(after)
		}));
		const connection = route ? this.in(1, image(route.corridor))?.connection ?? null : null;
		if (route && !connection) return false;
		for (const shaft of own) {
			if (!this.canSink(floor + 1, shaft, route !== void 0)) return false;
			this.sink(floor + 1, shaft, connection);
		}
		const inDug = /* @__PURE__ */ new Map();
		for (const { kind, cells } of rooms) {
			const moved = cells.map(image);
			if (!moved.every((cell) => this.isFree(floor, cell)) || !this.isConnected(moved)) return false;
			const room = this.add(kind, floor, moved, { connection });
			for (const cell of moved) inDug.set(cell, room);
			moved.forEach((cell, i) => moved.slice(i + 1).forEach((other) => {
				if (this.isNextTo(cell, other)) this.open(floor, "open", cell, other);
			}));
		}
		for (const { foot, after } of own) {
			if (!inDug.has(after)) return false;
			this.open(floor, "doorway", after, foot);
		}
		for (const [one, other] of doors) this.open(floor, "doorway", image(one), image(other));
		return !route || this.turnRoute(own, route.cut?.map(image), route.door?.map(image));
	}
	sink(upper, { before, head, foot }, connection) {
		for (const cell of [head, foot]) {
			const own = this.in(upper, cell);
			this.openings = this.openings.filter(({ floor, between }) => floor !== upper || !between.includes(cell));
			if (own) this.leave(own, own.cells.filter((one) => one !== cell));
		}
		const room = this.add("straightStair", upper - 1, [foot, head], {
			floorsHigh: 2,
			connection
		});
		this.stairs = [...this.stairs, {
			kind: "straight",
			room: room.id,
			bottom: {
				floor: upper - 1,
				cell: head
			},
			top: {
				floor: upper,
				cell: head
			}
		}];
		this.open(upper - 1, "open", foot, head);
		this.open(upper, "doorway", head, before);
	}
	/** Leaves a room only these of its cells. Where they no longer hang together, they are more than one room. */
	leave(room, cells) {
		const parts = [];
		for (const cell of cells) if (!parts.some((part) => part.includes(cell))) parts.push([...this.spreadOpen(room.floor, cell, new Set(cells))]);
		this.replace(room, parts.length ? [{
			...room,
			cells: cells.filter((cell) => parts[0].includes(cell))
		}] : []);
		for (const part of parts.slice(1)) this.add(room.kind, room.floor, part, {
			floorsHigh: room.floorsHigh,
			connection: room.connection
		});
	}
	/** Grows a room from a cell or more, as square as it comes, up to a size. */
	grow(start, size, isFree) {
		const cells = [start].flat();
		while (cells.length < size) {
			const next = /* @__PURE__ */ new Map();
			for (const cell of cells) for (const { id } of this.beside.get(cell)) if (!cells.includes(id) && isFree(id)) next.set(id, (next.get(id) ?? this.rng() * .8) + 1);
			if (next.size === 0) break;
			cells.push([...next].reduce((best, one) => one[1] > best[1] ? one : best)[0]);
		}
		return cells;
	}
	/** The shortest way through the earth from a cell to one that will do. */
	tunnel(start, isEnd, isFree, longest) {
		if (!isFree(start)) return void 0;
		const cameFrom = /* @__PURE__ */ new Map([[start, null]]);
		let edge = [start];
		for (let long = 1; long <= longest && edge.length > 0; long++) {
			const end = edge.find(isEnd);
			if (end !== void 0) {
				const way = [];
				for (let here = end; here !== null; here = cameFrom.get(here)) way.push(here);
				return way.reverse();
			}
			edge = edge.flatMap((here) => this.shuffled(this.beside.get(here)).flatMap(({ id }) => {
				if (cameFrom.has(id) || !isFree(id)) return [];
				cameFrom.set(id, here);
				return [id];
			}));
		}
	}
	/** How many parts were dug, each from a stair of its own. */
	digParts(floor, most, shaftsNow) {
		let dug = 0;
		/** The first starts by a court, if one can, for light wells. */
		const inOrder = (shafts) => this.shuffled(shafts).sort((a, b) => dug === 0 && floor === 0 ? Number(this.isByCourt(b.after)) - Number(this.isByCourt(a.after)) : 0);
		for (let tries = 0, shafts = inOrder(shaftsNow()); dug < most && tries < TRIED$1 && shafts.length > 0; tries++) {
			const dig = this.partFrom(floor, shafts.shift());
			if (!dig || !this.forImages((image) => this.put(dig, image))) continue;
			dug++;
			shafts = inOrder(shaftsNow());
		}
		return dug;
	}
	/** A passage from a stair's foot, to a crypt if there is a place for one near, with rooms along it. */
	partFrom(floor, shaft) {
		const taken = /* @__PURE__ */ new Set([shaft.head, shaft.foot]);
		const isFree = (cell) => !taken.has(cell) && this.isFree(floor, cell);
		const rooms = [];
		const doors = [];
		const dig = (kind, cells, door) => {
			rooms.push({
				kind,
				cells
			});
			doors.push(door);
			for (const cell of cells) taken.add(cell);
		};
		let passage;
		const crypt = this.shuffled(this.rooms.filter(({ kind, floor: on, cells }) => on === 1 && (kind === "greatHall" || kind === "destinationRoom") && cells.length >= CELLS.crypt[0])).map(({ cells }) => {
			const under = new Set(cells.filter(isFree));
			return under.size < CELLS.crypt[0] ? [] : this.grow(this.shuffled([...under])[0], this.between(CELLS.crypt), (cell) => under.has(cell));
		}).find((cells) => {
			if (cells.length < CELLS.crypt[0] || cells.includes(shaft.after)) return false;
			const own = new Set(cells);
			passage = this.tunnel(shaft.after, (cell) => this.beside.get(cell).some(({ id }) => own.has(id)), (cell) => isFree(cell) && !own.has(cell), CELLS.passage[1]);
			return passage !== void 0;
		});
		if (crypt) dig("crypt", crypt, [passage.at(-1), this.beside.get(passage.at(-1)).find(({ id }) => crypt.includes(id)).id]);
		passage = this.lengthen(passage ?? [shaft.after], this.between(CELLS.passage), isFree);
		if (!passage) return void 0;
		for (const cell of passage) taken.add(cell);
		const sides = this.shuffled(passage.flatMap((cell) => this.beside.get(cell).map(({ id }) => [cell, id])));
		sides.sort(([, a], [, b]) => Number(this.isUnderSky(b)) - Number(this.isUnderSky(a)));
		const wanted = this.between([2, 4]);
		for (const [cell, id] of sides) {
			if (rooms.length >= wanted) break;
			if (!isFree(id)) continue;
			const kind = rooms.some(({ kind: one }) => one === "cellar") && this.rng() < .55 ? "storeRoom" : "cellar";
			const cells = this.grow(id, this.between(CELLS[kind]), isFree);
			if (cells.length < CELLS.storeRoom[0]) continue;
			dig(cells.length < CELLS.cellar[0] ? "storeRoom" : "cellar", cells, [cell, id]);
		}
		return rooms.length === 0 ? void 0 : {
			floor,
			shafts: [shaft],
			rooms: [{
				kind: "corridor",
				cells: passage
			}, ...rooms],
			doors
		};
	}
	/** Goes on from the end of a passage, without turning back beside itself. */
	lengthen(passage, long, isFree) {
		const way = passage.slice();
		if (!isFree(way[0])) return void 0;
		while (way.length < long) {
			const end = way.at(-1);
			const on = this.shuffled(this.beside.get(end).map(({ id }) => id)).filter((id) => isFree(id) && !way.includes(id) && this.beside.get(id).filter(({ id: near }) => way.includes(near)).length === 1);
			if (on.length === 0) break;
			const straight = way.length > 1 ? this.onFrom(way.at(-2), end) : void 0;
			way.push(straight !== void 0 && on.includes(straight) && this.rng() < .75 ? straight : on[0]);
		}
		return way;
	}
	/**
	* Sends a route down on the ground floor: by a stair beside it or on it, in its corridor or in a corner of a room that it
	* goes through, then through a crypt, and up by another further along. The way over them is closed, or taken by the
	* stairs, so the number of separate routes stays what it was. What is left of it keeps whatever hangs on it.
	*/
	sendRouteDown(most) {
		const beside = /* @__PURE__ */ new Map();
		for (const shaft of this.shaftsFrom(1, true)) beside.set(shaft.before, [...beside.get(shaft.before) ?? [], shaft]);
		const digs = this.routes.flatMap((route, number) => this.kept.has(number) ? [] : this.dipsOf(route.slice(0, route.findIndex(({ floor }) => floor > 1)).map(({ cell }) => cell), beside));
		let sent = 0;
		const hasCrossing = findCrossings(this.plan).length > 0;
		const keepsCrossing = () => !hasCrossing || findCrossings({
			...this.plan,
			rooms: this.rooms,
			routes: this.routes
		}).length > 0;
		for (const dig of this.shuffled(digs).slice(0, TRIED$1)) if (sent < most && this.forImages((image) => this.put(dig, image), keepsCrossing)) sent++;
	}
	/** All the ways for one route to go down, by its cells on the ground floor before it first goes up. */
	dipsOf(ground, beside) {
		const roomAt = (i) => this.in(1, ground[i]);
		/** The stairs that leave the route at a place, going on or coming back: beside it, or in its next two cells. From a room, any beside its cells, counted at the last place in it that way. */
		const shaftsAt = (i, way) => {
			const [room, next] = [roomAt(i), ground[i + way]];
			return [...(isWayThrough(room) && next !== void 0 && room.cells.includes(next) ? [] : isWayThrough(room) ? room.cells : [ground[i]]).flatMap((cell) => beside.get(cell) ?? []).map((shaft) => ({
				shaft,
				isBeside: true
			})), ...this.shaftIn([
				0,
				1,
				2
			].map((k) => ground[i + way * k])).map((shaft) => ({
				shaft,
				isBeside: false
			}))];
		};
		const digs = [];
		ground.forEach((_, i) => {
			for (const one of shaftsAt(i, 1)) {
				let way = roomAt(i).connection;
				for (let j = i + 1; j < ground.length; j++) {
					const room = roomAt(j);
					way ??= room.connection;
					if (!way) break;
					const isOn = isSameWay(room.connection, way);
					if (!isOn && !isEndOf(room, way) || !isSameWay(roomAt(i).connection, way) && !isEndOf(roomAt(i), way)) break;
					for (const other of shaftsAt(j, -1)) {
						const dig = this.dipBetween(one.shaft, other.shaft);
						const corridor = ground.slice(i, j + 1).find((cell) => this.in(1, cell).connection !== null);
						if (!dig) continue;
						if (one.isBeside && other.isBeside) {
							const cut = this.cutBetween(ground.slice(i, j + 1));
							if (cut) digs.push({
								...dig,
								route: {
									corridor,
									cut
								}
							});
							continue;
						}
						const [first, last] = [i + (one.isBeside ? 1 : 3), j - (other.isBeside ? 1 : 3)];
						if (one.isBeside || other.isBeside || last === first - 1) digs.push({
							...dig,
							route: { corridor }
						});
						else if (last >= first) {
							const door = this.otherDoor([...new Set(ground.slice(first, last + 1).flatMap((cell) => isWayThrough(this.in(1, cell)) ? this.in(1, cell).cells : [cell]))], [one.shaft, other.shaft]);
							if (door) digs.push({
								...dig,
								route: {
									corridor,
									door
								}
							});
						}
					}
					if (!isOn) break;
				}
			}
		});
		return digs;
	}
	/** Where to close the way between two places on a route: nearest to the middle, in a corridor or between two rooms. */
	cutBetween(cells) {
		const middle = (cells.length - 1) / 2;
		const all = cells.slice(1).flatMap((next, i) => this.in(1, cells[i]) !== this.in(1, next) || this.in(1, next).kind === "corridor" ? [i] : []);
		if (all.length === 0) return void 0;
		const i = all.reduce((best, one) => Math.abs(one + .5 - middle) < Math.abs(best + .5 - middle) ? one : best);
		return [cells[i], cells[i + 1]];
	}
	/** The stair down in a corridor's two cells after a place, if they run straight on. */
	shaftIn([before, head, foot]) {
		if (!before || !head || !foot || this.onFrom(before, head) !== foot || this.in(1, head)?.kind !== "corridor") return [];
		const after = this.onFrom(head, foot);
		const shaft = after && {
			before,
			head,
			foot,
			after
		};
		return shaft && this.canSink(1, shaft, true) ? [shaft] : [];
	}
	dipBetween(down, up) {
		const own = [
			down.head,
			down.foot,
			up.head,
			up.foot
		];
		if (new Set(own).size < 4 || [
			down.after,
			up.after,
			down.before,
			up.before
		].some((cell) => own.includes(cell))) return void 0;
		const isFree = (one) => !own.includes(one) && this.isFree(0, one);
		const way = this.tunnel(down.after, (one) => one === up.after, isFree, CELLS.dip[1]);
		return way && way.length >= CELLS.dip[0] ? {
			floor: 0,
			shafts: [down, up],
			...this.cryptOn(way, isFree)
		} : void 0;
	}
	/** A new door for a stretch of corridor that both stairs cut off, with the rooms that hang on it: from a room beside them that is reached some other way. */
	otherDoor(stretch, shafts) {
		const cut = new Set(shafts.flatMap(({ head, foot }) => [head, foot]));
		const own = new Set(stretch);
		const roomsOf = (cell) => this.openings.filter(({ floor, between }) => floor === 1 && between.includes(cell)).flatMap(({ between }) => between);
		for (const cell of own) for (const next of [...roomsOf(cell), ...stretch.includes(cell) ? [] : this.in(1, cell).cells]) if (!cut.has(next)) own.add(next);
		if (this.stairs.some(({ bottom, top }) => [bottom, top].some(({ floor, cell }) => floor === 1 && own.has(cell))) || [...own].some((cell) => {
			const { place, connection } = this.in(1, cell);
			return place !== null || connection !== null && !stretch.includes(cell);
		})) return void 0;
		const isGood = (cell) => {
			const room = this.in(1, cell);
			return room !== void 0 && !own.has(cell) && !cut.has(cell) && room.place === null && [
				"chamber",
				"greatHall",
				"corridor",
				"courtyard"
			].includes(room.kind) && !this.isSunken(cell);
		};
		for (const cells of [stretch, [...own].filter((cell) => this.in(1, cell).kind === "chamber" && !this.isSunken(cell))]) {
			const doors = cells.flatMap((cell) => this.beside.get(cell).filter(({ id }) => isGood(id) && !this.isBehindOutsideStair(id, cell)).map(({ id }) => [id, cell]));
			if (doors.length > 0) return this.shuffled(doors)[0];
		}
	}
	/** The way between two stairs, with a crypt round its middle. */
	cryptOn(way, isFree) {
		const middle = Math.floor((way.length - 1) / 2);
		const first = Math.max(0, middle - 1);
		const last = Math.min(way.length - 1, middle + 1);
		const inside = way.slice(first, last + 1);
		const crypt = this.grow(inside, this.between([5, 9]), (cell) => isFree(cell) && !way.includes(cell));
		const [before, after] = [way.slice(0, first), way.slice(last + 1)];
		return {
			rooms: [
				...before.length ? [{
					kind: "corridor",
					cells: before
				}] : [],
				{
					kind: "crypt",
					cells: crypt
				},
				...after.length ? [{
					kind: "corridor",
					cells: after
				}] : []
			],
			doors: [...before.length ? [[before.at(-1), inside[0]]] : [], ...after.length ? [[inside.at(-1), after[0]]] : []]
		};
	}
	/** Takes a route down its two stairs, and sees to what is left of the corridor over it. */
	turnRoute([down, up], cut, door) {
		if (cut) {
			const isCut = ({ floor, between }) => floor === 1 && cut.every((cell) => between.includes(cell));
			if (!this.openings.some(isCut)) return false;
			this.openings = this.openings.filter((opening) => !isCut(opening));
			const room = this.in(1, cut[0]);
			if (room.cells.includes(cut[1])) this.leave(room, room.cells);
			if (this.in(1, cut[0]) === this.in(1, cut[1])) return false;
		}
		if (door) {
			if (!this.in(1, door[1]) || !this.in(1, door[0]) || this.isSunken(door[0])) return false;
			this.open(1, "doorway", door[0], door[1]);
		}
		const at = (route, cell) => route.findIndex((spot) => spot.floor === 1 && spot.cell === cell);
		/** Where a route is in the room of a cell that it need not go through: at its first place there, or its last. */
		const inRoom = (route, cell, isLast) => {
			const room = this.in(1, cell);
			if (!room || !isWayThrough(room)) return at(route, cell);
			const places = route.flatMap((spot, i) => spot.floor === 1 && room.cells.includes(spot.cell) ? [i] : []);
			return (isLast ? places.at(-1) : places[0]) ?? -1;
		};
		const index = this.routes.findIndex((route, i) => inRoom(route, up.before, true) >= 0 && !this.dips.has(i) && !this.kept.has(i));
		if (index < 0) return false;
		const route = this.routes[index];
		const [leaves, comes] = [inRoom(route, down.before, false), inRoom(route, up.before, true)];
		const aside = this.walk(1, route[Math.max(0, leaves)].cell, down.before);
		const start = aside && [...route.slice(0, Math.max(0, leaves)).map(({ cell }) => cell), ...aside];
		const back = this.walk(1, up.before, route[comes].cell);
		const under = this.walk(0, down.foot, up.foot);
		if (!under || !start || !back) return false;
		const isWithin = (cells, cell) => cells.every((one) => this.in(1, one) === this.in(1, cell));
		if (leaves >= 0 && !isWithin(aside, down.before) || !isWithin(back, up.before)) return false;
		const spot = (floor) => (cell) => ({
			floor,
			cell
		});
		this.routes = this.routes.map((was, i) => i !== index ? was : [
			...start.map(spot(1)),
			spot(1)(down.head),
			spot(0)(down.head),
			...under.map(spot(0)),
			spot(0)(up.head),
			spot(1)(up.head),
			...back.map(spot(1)),
			...route.slice(comes + 1)
		]);
		this.dips.add(index);
		const taken = new Set([down, up].flatMap(({ head, foot }) => [head, foot]));
		if (this.routes.some((one, i) => one.some(({ floor, cell }, k) => floor === 1 && taken.has(cell) && !(i === index && one[k + 1]?.floor === 0 || i === index && one[k - 1]?.floor === 0)))) return false;
		if (door) for (const cell of route.filter(({ floor }) => floor === 1).map((one) => one.cell)) {
			const room = this.in(1, cell);
			if (room?.connection && !this.routes[index].some((one) => one.floor === 1 && room.cells.includes(one.cell))) this.replace(room, [{
				...room,
				connection: null
			}]);
		}
		return true;
	}
	spreadOpen(floor, start, within) {
		const seen = /* @__PURE__ */ new Set([start]);
		for (const here of seen) for (const { between, floor: on } of this.openings) if (on === floor && between.includes(here)) {
			for (const cell of between) if (within.has(cell)) seen.add(cell);
		}
		return seen;
	}
	/** The shortest walk on one floor. */
	walk(floor, start, end) {
		const next = /* @__PURE__ */ new Map();
		for (const { floor: on, between: [a, b] } of this.openings) if (on === floor) for (const [p, q] of [[a, b], [b, a]]) next.set(p, [...next.get(p) ?? [], q]);
		const cameFrom = /* @__PURE__ */ new Map([[start, null]]);
		for (const [here] of cameFrom) for (const there of next.get(here) ?? []) if (!cameFrom.has(there)) cameFrom.set(there, here);
		if (!cameFrom.has(end)) return void 0;
		const way = [];
		for (let here = end; here !== null; here = cameFrom.get(here)) way.push(here);
		return way.reverse();
	}
	/** Sinks the floors of some halls by half a storey, with steps down inside every door. */
	sinkHalls(most) {
		const halls = this.shuffled(this.rooms.filter((room) => canSinkFloor(room))).sort((a, b) => Number(b.kind === "greatHall") - Number(a.kind === "greatHall"));
		let sunk = 0;
		for (const { cells: [cell] } of halls) if (sunk < most && !this.isSunken(cell) && this.forImages((image) => this.sinkHall(image(cell)))) sunk++;
	}
	sinkHall(cell) {
		const hall = this.in(1, cell);
		if (!hall || !canSinkFloor(hall)) return false;
		if (this.sunken.some(({ room }) => room === hall.id)) return true;
		if (hall.cells.some((one) => this.banks.has(one) || this.in(0, one))) return false;
		const steps = hall.cells.flatMap((one) => this.waysThrough(1, one).filter(({ between }) => between.some((id) => !hall.cells.includes(id))).map(({ between, edge }) => ({
			cell: one,
			from: between.find((id) => id !== one),
			edge
		})));
		const taken = new Set(steps.map((one) => one.cell));
		if (steps.length === 0 || taken.size < steps.length) return false;
		const floor = hall.cells.filter((one) => !taken.has(one));
		if (!steps.every((one) => {
			const on = this.onFrom(one.from, one.cell);
			return this.isSquare(one.cell) && on !== void 0 && floor.includes(on);
		})) return false;
		if (floor.length < CELLS.sunkenFloor || !this.isConnected(floor)) return false;
		if (hall.cells.flatMap((one) => this.cells.get(one).sides.filter(({ beyond, length }) => length > .99 && beyond !== void 0 && !this.solid.has(beyond) && (this.in(1, beyond) === void 0 || this.in(1, beyond).openToSky))).length < LIT_WALLS) return false;
		const footOf = new Map(steps.map((one) => [one.cell, this.onFrom(one.from, one.cell)]));
		const isShut = (a, b) => [[a, b], [b, a]].some(([on, beside]) => footOf.has(on) && footOf.get(on) !== beside && hall.cells.includes(beside));
		const openings = this.openings.filter(({ floor: on, kind, between: [a, b] }) => on !== 1 || kind !== "open" || !isShut(a, b));
		if (this.routes.some((route) => route.some((spot, i) => i > 0 && spot.floor === 1 && route[i - 1].floor === 1 && isShut(route[i - 1].cell, spot.cell)))) return false;
		this.openings = openings;
		this.sunken = [...this.sunken, {
			room: hall.id,
			depth: 1,
			steps: steps.map(({ cell: one, edge }) => ({
				cell: one,
				edge
			}))
		}];
		return true;
	}
	/** Whether a cell is a court's, with nothing over it. */
	isUnderSky(cell) {
		return this.in(1, cell)?.kind === "courtyard" && !this.overhead.has(cell) && !this.plan.cloisters.some(({ garth }) => garth === this.in(1, cell).id);
	}
	/** Whether two light wells would stand close together. */
	isNear(one, other) {
		const [[ax, ay], [bx, by]] = [this.cells.get(one).centre, this.cells.get(other).centre];
		return Math.hypot(ax - bx, ay - by) < WELLS_APART;
	}
	isByCourt(cell) {
		return [cell, ...this.beside.get(cell).map(({ id }) => id)].some((one) => this.isUnderSky(one));
	}
	/** Opens shafts from courts into the rooms right under them, one at most for each room. */
	openWells(most) {
		/** Whether people can still go everywhere in a court, past a well in the middle of one of its cells. */
		const leavesWay = (cell) => {
			const court = this.in(1, cell);
			const taken = /* @__PURE__ */ new Set([cell, ...this.wells.map((well) => well.cell)]);
			const left = court.cells.filter((one) => !taken.has(one));
			return left.length > 0 && this.isConnected(left) && this.waysThrough(1, cell).length === 0 && !this.isByOutsideStair(cell);
		};
		const put = (cell) => {
			const room = this.in(0, cell);
			if (this.wells.some((well) => well.cell === cell)) return true;
			if (!room || !this.isUnderSky(cell) || this.wells.some((well) => well.room === room.id || this.isNear(well.cell, cell)) || !leavesWay(cell)) return false;
			this.wells = [...this.wells, {
				room: room.id,
				court: this.in(1, cell).id,
				cell,
				at: this.cells.get(cell).centre,
				half: WELL_HALF
			}];
			return true;
		};
		const cells = this.shuffled(this.rooms.filter(({ kind, floor }) => floor === 0 && kind !== "straightStair").flatMap(({ cells: own }) => own.filter((cell) => this.isUnderSky(cell) && this.isSquare(cell))));
		let opened = 0;
		for (const cell of cells) if (opened < most && !this.wells.some((well) => well.cell === cell) && this.forImages((image) => put(image(cell)))) opened++;
	}
};
/** Great halls, and other rooms of the castle's own that are large enough for one. */
var canSinkFloor = ({ kind, floor, cells }) => floor === 1 && (kind === "greatHall" || kind === "chamber") && cells.length > CELLS.sunkenFloor;
var isSameWay = (one, other) => one !== null && other !== null && one.from === other.from && one.to === other.to;
/** Whether a room is where a way from place to place starts or ends. */
var isEndOf = ({ kind, place }, way) => kind === "gateHall" || place !== null && (place === way.from || place === way.to);
var placeKey = ([x, y]) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
// ../edsaperia/castle/src/floorplan/vary.ts
/** The share of the rooms that could be changed that are. */
var CHANGED = .2;
/**
* Makes a finished symmetric castle nearly symmetric: some of its own rooms at the ends of the ways get their door
* in another wall, or a wall across them. Every cell keeps its kind, and every room its way in. Both parts of a room with
* a wall across it have more than `smallest` cells.
*/
function vary(building, motions, rng, smallest = 0) {
	building.endSymmetry();
	const { lattice, rooms } = building;
	const images = motions.map((motion) => imagesOf(lattice, motion));
	const pick = (choices) => choices[Math.floor(rng() * choices.length)];
	const doorsOf = /* @__PURE__ */ new Map();
	for (const opening of building.openings) {
		const ends = [opening.one, opening.other].map((cell) => building.owner[opening.floor][cell]);
		if (ends[0] === ends[1]) continue;
		for (const end of ends) doorsOf.set(end, [...doorsOf.get(end) ?? [], opening]);
	}
	const isEnd = (index) => {
		const { kind, place, connection, cells } = rooms[index];
		return kind === "chamber" && place === null && connection === null && cells.length > 0 && doorsOf.get(index)?.length === 1;
	};
	const ends = rooms.flatMap((_, index) => isEnd(index) ? [index] : []);
	const changed = /* @__PURE__ */ new Set();
	const drop = /* @__PURE__ */ new Set();
	let left = Math.max(1, Math.round(ends.length * CHANGED / motions.length));
	for (const index of ends.map((end) => [rng(), end]).sort((x, y) => x[0] - y[0]).map(([, end]) => end)) {
		if (left === 0) break;
		const { floor, cells } = rooms[index];
		const group = new Set(cells);
		if (images.slice(1).some((image) => cells.some((cell) => group.has(image[cell]) || changed.has(`${floor}/${image[cell]}`)))) continue;
		const door = doorsOf.get(index)[0];
		const doorCell = group.has(door.one) ? door.one : door.other;
		const others = cells.flatMap((cell) => lattice.neighbours[cell].filter((n) => {
			const owner = n < 0 ? -1 : building.owner[floor][n];
			if (owner < 0 || group.has(n) || cell === doorCell && (n === door.one || n === door.other)) return false;
			const { kind, floor: on } = rooms[owner];
			return on === floor && !isEnd(owner) && [
				"corridor",
				"courtyard",
				"greatHall",
				"chamber",
				"wallWalk"
			].includes(kind);
		}).map((n) => ({
			cell,
			n
		})));
		const cuts = [lattice.a, lattice.b].flatMap((axis) => range$1(Math.min(...cells.map(axis)) + 1, Math.max(...cells.map(axis))).map((at) => ({
			axis,
			at
		})));
		if (others.length > 0 && (cuts.length === 0 || rng() < .5)) {
			const { cell, n } = pick(others);
			drop.add(door);
			building.open(floor, n, cell);
		} else if (cuts.length > 0) {
			const { axis, at } = pick(cuts);
			const far = cells.filter((cell) => axis(cell) < at !== axis(doorCell) < at);
			if ([far, cells.filter((cell) => !far.includes(cell))].some((part) => part.length <= smallest || joined(lattice, part).length !== 1)) continue;
			const between = building.openings.filter((opening) => opening.floor === floor && group.has(opening.one) && group.has(opening.other) && far.includes(opening.one) !== far.includes(opening.other));
			if (between.length === 0) continue;
			for (const opening of between) drop.add(opening);
			rooms[index].cells = cells.filter((cell) => !far.includes(cell));
			building.addRoom("chamber", floor, far);
			const { one, other } = pick(between);
			building.open(floor, one, other);
		} else continue;
		for (const cell of cells) changed.add(`${floor}/${cell}`);
		left--;
	}
	const kept = building.openings.filter((opening) => !drop.has(opening));
	building.openings.splice(0, building.openings.length, ...kept);
}
var range$1 = (from, to) => Array.from({ length: Math.max(to - from + 1, 0) }, (_, i) => from + i);
/** A real-world length, in grid units. */
var metres = (length) => length / 2;
// ../edsaperia/castle/src/architecture/measures.ts
/** A wall stands wholly inside the cell that owns it, this far in from the edge. */
var WALL_THICKNESS = .12;
// ../edsaperia/castle/src/architecture/arches.ts
/**
* The height of an arch above its springing, x in from one side. A rise of half the span is a semicircle; more is a
* pointed arch of two arcs; less is half an ellipse.
*/
function archHeight(x, halfSpan, rise) {
	if (rise < halfSpan) return rise * Math.sqrt(Math.max(0, 1 - (1 - x / halfSpan) ** 2));
	const radius = (halfSpan ** 2 + rise ** 2) / (2 * halfSpan);
	return Math.sqrt(Math.max(0, radius ** 2 - (radius - x) ** 2));
}
/** From 0 to 1, closer together at the start, where an arch is steepest. */
var archStops = (count) => Array.from({ length: count + 1 }, (_, i) => 1 - Exact.cos(i / count * (Math.PI / 2)));
Math.sqrt(3) / 2;
// ../edsaperia/castle/src/doorFitting.ts
var DOOR = {
	/** Between a leaf and the stone, and between two leaves. */
	gap: metres(.01),
	/** A plank is about this wide. */
	plank: metres(.2),
	thick: metres(.07),
	/** Leaves hang this far over the floor, to pass over a carpet. */
	foot: metres(.03),
	/** The most a single leaf can fill; a wider way has two. */
	widestSingle: metres(1.9),
	narrowest: metres(.6)
};
metres(.72), metres(1.7), metres(.12), metres(.14);
metres(.46), metres(.62), metres(.05), metres(.12);
metres(.13), metres(.03), metres(.05);
metres(.34), metres(.07), metres(.15), metres(1.95), metres(.5);
DOOR.thick + metres(.05), metres(.05), metres(.022);
/** Tall iron railings, and the stone that goes with them. */
var RAILINGS = {
	height: metres(3.4),
	apart: metres(.15),
	bar: metres(.03),
	rail: metres(.05),
	spear: metres(.16),
	/** The low wall that some stand on. */
	base: metres(.8),
	baseThick: metres(.3),
	post: metres(.4),
	postHeight: metres(3.8)
};
// ../edsaperia/castle/src/castle/measures.ts
var FLOOR$3 = 2;
/** A shared wall is split half into each cell (Ed's ruling A3): this is one half. An outside wall has one half outside. */
var HALF_WALL = WALL_THICKNESS;
/** The shaft or pier round every corner where walls meet. It covers their ends, and carries the vault's ribs. */
var PIER = .19;
/** A column standing free, where a room's cells are open to each other all round. */
var COLUMN = .125;
/** The top of the vaults and the underside of timber ceilings, under the floor above. */
var VAULT_TOP = 1.9;
var TIMBER_CEILING = 1.86;
var PARAPET$1 = .5;
/** The moulded ledge along the top of an outside wall, and the one inside at the foot of a hall's upper storey. */
var LEDGE$3 = {
	proud: .05,
	deep: .15
};
var INNER_LEDGE = {
	proud: .06,
	deep: .1
};
/** How far outside walls go into the ground, which is not quite level. */
var FOOTING$1 = .6;
/** And over a room below the ground, whose vault is close under it. */
var OVER_ROOM = .06;
var pointed = (width) => width * Math.sqrt(3) / 2;
function wayThrough(kind, length) {
	if (kind === "gate" || kind === "greatGrille") return {
		width: 1.24,
		springing: .82,
		top: 1.72,
		sill: 0
	};
	if (kind === "arcade") return {
		width: length - 2 * PIER - .02,
		springing: .95,
		top: length < 1.5 ? 1.5 : 1.66,
		sill: 0
	};
	if (kind === "railing" || kind === "railingOnBase") return {
		...wayThrough("arcade", length),
		width: length - 2 * PIER - .12,
		sill: kind === "railing" ? 0 : RAILINGS.base
	};
	if (kind === "cloisterArch") return {
		...wayThrough("arcade", length),
		sill: .3
	};
	if (kind === "narrowArcade") return {
		width: length - .68,
		springing: .95,
		top: 1.6,
		sill: 0
	};
	const width = length < 1.5 ? .56 : .86;
	return {
		width,
		springing: .82,
		top: .82 + pointed(width),
		sill: 0
	};
}
/** The heights of a vault in the top storey of a room `floorsHigh` floors high. */
function vaultHeights(floorsHigh) {
	return floorsHigh > 1 ? {
		springing: .5,
		edge: 1.72,
		crown: VAULT_TOP
	} : {
		springing: 1.02,
		edge: 1.76,
		crown: VAULT_TOP
	};
}
// ../edsaperia/castle/src/floorplan/walkways.ts
/** How far a walkway's outer edge is from the middle of the wall it runs along: 1.6 m. */
var WALKWAY_REACH = .8;
/** An outside stair goes this far along for each storey it climbs: steps of 20 cm, each 30 cm deep. */
var RUN$1 = 3;
/** Clear ground before the foot of a stair. */
var BEFORE_FOOT = .6;
/** Half of what is level before a door at the head of a stair. */
var HALF_LANDING = .55;
/** The most of each kind. */
var MOST$2 = {
	none: {
		gallery: 0,
		balcony: 0,
		outsideStair: 0
	},
	some: {
		gallery: 2,
		balcony: 5,
		outsideStair: 2
	},
	many: {
		gallery: 8,
		balcony: 14,
		outsideStair: 4
	}
};
/** Balconies keep this far from each other. */
var BALCONIES_APART = 5;
/** Nothing hangs over the way in to a gate. */
var FROM_GATE = 6;
var STAIRS = [
	"stairTower",
	"straightStair",
	"stairwell"
];
/** With `overlooks`, the places that are to look down into another, whatever else there is to be: each has a gallery with a door from it. */
function addWalkways(plan, overlooks = []) {
	const { walkways, cloisters } = plan.recipe;
	if (walkways === "none" && cloisters === 0 && overlooks.length === 0) return plan;
	return new Planner(plan).add(overlooks);
}
var FLOOR$2 = 2;
var turnAt$1 = (one, next) => {
	const [[ax, ay], [bx, by]] = [direction(...one.edge), direction(...next.edge)];
	return Exact.atan2(ax * by - ay * bx, ax * bx + ay * by);
};
/** Whether a walkway goes on round a corner into its next side, turning towards its open side as in the corner of a court. */
var isInnerCorner = (one, next) => one !== void 0 && next !== void 0 && turnAt$1(one, next) > .1;
/**
* An outside stair's deck, from its foot up. It is level in the corners it turns and before its door. `along` its sides is
* measured from where each starts. What there is to spare is left clear before its foot; that is below 0 if there is not enough.
*/
function stairDeck({ sides, floor, footFirst, doors }) {
	const order = sides.map((_, i) => footFirst ? i : sides.length - 1 - i);
	const rise = (floor - 1) * FLOOR$2;
	const [run, last] = [(floor - 1) * RUN$1, order.at(-1)];
	const doorAt = (() => {
		const { edge: [from, to] } = sides[last];
		const [p, q] = doors[0].edge;
		return distance(from, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]) / distance(from, to);
	})();
	/** Where each side can be climbed, the way it is climbed: how far from its lower end, and to where. */
	const free = order.map((i) => {
		const length = distance(...sides[i].edge);
		const [before, after] = [isInnerCorner(sides[i - 1], sides[i]), isInnerCorner(sides[i], sides[i + 1])].map((is) => is ? WALKWAY_REACH : 0);
		const [start, end] = footFirst ? [before, length - after] : [after, length - before];
		const door = (footFirst ? doorAt : 1 - doorAt) * length;
		return {
			i,
			length,
			start,
			end: i === last ? Math.min(end, door - HALF_LANDING) : end
		};
	});
	const spare = free.reduce((sum, { start, end }) => sum + Math.max(0, end - start), 0) - run;
	const pieces = [];
	const add = (i, length, start, end, low, high) => {
		if (end - start > 1e-6) pieces.push(footFirst ? {
			side: i,
			from: start,
			to: end,
			low,
			high
		} : {
			side: i,
			from: length - end,
			to: length - start,
			low: high,
			high: low
		});
	};
	let [left, height] = [Math.max(0, spare), 0];
	for (const { i, length, start, end } of free) {
		const skipped = Math.min(left, Math.max(0, end - start));
		left -= skipped;
		const foot = start + skipped;
		if (height > 0) add(i, length, 0, start, height, height);
		if (end > foot) {
			const next = Math.min(rise, height + (end - foot) / run * rise);
			add(i, length, foot, end, height, next);
			height = next;
		}
		if (height > 0) add(i, length, Math.max(foot, end), length, height, height);
	}
	return {
		pieces,
		spare
	};
}
/** Whether a place is within an outline, of any shape. */
function isInside(outline, x, y) {
	let is = false;
	outline.forEach(([ax, ay], i) => {
		const [bx, by] = outline[(i + 1) % outline.length];
		if (ay > y !== by > y && x < ax + (bx - ax) * (y - ay) / (by - ay)) is = !is;
	});
	return is;
}
var Planner = class {
	plan;
	cells;
	rng;
	at = /* @__PURE__ */ new Map();
	rooms;
	openings;
	walkways = [];
	cloisters = [];
	motions;
	/** Cells of floors with a walkway in them. */
	used = /* @__PURE__ */ new Set();
	constructor(plan) {
		this.plan = plan;
		this.cells = planCellsOf(plan.floors[0].cuts);
		this.rng = createRng(plan.seed * 6101 + 17);
		this.rooms = plan.rooms.map((room) => ({ ...room }));
		this.openings = plan.openings.slice();
		const { symmetry, symmetryDegree } = plan.recipe;
		this.motions = symmetryDegree === "full" || symmetryDegree === "nearly" ? MOTIONS[symmetry] : MOTIONS.none;
		for (const { floor, solid } of plan.floors) for (const cell of solid) this.at.set(`${floor} ${cell}`, "solid");
		this.fill();
	}
	fill() {
		for (const room of this.rooms) for (let i = 0; i < room.floorsHigh; i++) for (const cell of room.cells) this.at.set(`${room.floor + i} ${cell}`, room);
	}
	add(overlooks) {
		const { walkways, cloisters } = this.plan.recipe;
		const most = MOST$2[walkways];
		for (const { from, over } of overlooks) {
			const [room, hall] = [from, over].map((id) => this.rooms.find(({ place }) => place === id));
			if (room && hall && hall.floorsHigh > 1 && room.floor === hall.floor + 1) this.lineHall(hall, room);
		}
		this.layCloisters(cloisters);
		this.climbCourts(most.outsideStair);
		this.lineHalls(most.gallery);
		this.hangBalconies(most.balcony);
		return {
			...this.plan,
			rooms: this.rooms,
			openings: this.openings,
			walkways: this.walkways.map((one, i) => ({
				...one,
				id: `walkway-${i + 1}`
			})),
			cloisters: this.cloisters
		};
	}
	in(floor, cell) {
		return cell === void 0 ? void 0 : this.at.get(`${floor} ${cell}`);
	}
	isIndoors(there) {
		return typeof there === "object" && !there.openToSky;
	}
	isBuilt(floor, cell) {
		const there = this.in(floor, cell);
		return there === "solid" || this.isIndoors(there);
	}
	openingAt(floor, one, other) {
		return this.openings.find((opening) => opening.floor === floor && opening.between.includes(one) && other !== void 0 && opening.between.includes(other)) ?? this.walkways.flatMap(({ doors }) => doors).find((door) => door.floor === floor && door.between.includes(one) && other !== void 0 && door.between.includes(other));
	}
	/** The next wall along, for a walk that keeps it on the right, through cells that `isOpen` holds for. */
	stepAfter({ cell, i }, isOpen) {
		let here = this.cells.get(cell);
		let k = (i + 1) % here.sides.length;
		for (let turns = 0; turns < 40; turns++) {
			const side = here.sides[k];
			if (side.beyond === void 0 || !isOpen(side.beyond)) return {
				cell: here.id,
				i: k,
				side
			};
			const beyond = this.cells.get(side.beyond);
			const back = beyond.sides.findIndex(({ beyond: other, to }) => other === here.id && distance(to, side.from) < 1e-6);
			here = beyond;
			k = (back + 1) % beyond.sides.length;
		}
		throw new Error("A wall that never ends.");
	}
	/** The walls round a group of cells, each as a ring. */
	ringsOf(cells) {
		const own = new Set(cells);
		const seen = /* @__PURE__ */ new Set();
		const rings = [];
		for (const cell of cells) this.cells.get(cell).sides.forEach((side, i) => {
			if (side.beyond !== void 0 && own.has(side.beyond) || seen.has(`${cell} ${i}`)) return;
			const ring = [];
			for (let step = {
				cell,
				i,
				side
			}; !seen.has(`${step.cell} ${step.i}`); step = this.stepAfter(step, (id) => own.has(id))) {
				seen.add(`${step.cell} ${step.i}`);
				ring.push(step);
			}
			rings.push(ring);
		});
		return rings;
	}
	/** Whether another wall leans in over an end of this one, as beside an octagon, so that a walkway would run out to nothing there. */
	isPinched(floor, { cell, side: { from, to } }) {
		const mayRise = (id) => this.cells.get(id).cell.shape === "octagon" && [
			1,
			2,
			3
		].some((down) => this.isBuilt(floor - down, id));
		const isOnPiers = (id) => this.cells.get(id).cell.shape === "octagon" && !this.isBuilt(floor, id) && !this.isUnderSky(floor, id);
		const isWall = (id) => this.in(floor, id) !== this.in(floor, cell) || this.in(floor, id) === void 0 && mayRise(id) || isOnPiers(id);
		const near = [cell, ...this.cells.get(cell).sides.flatMap(({ beyond }) => beyond !== void 0 && !isWall(beyond) ? [beyond] : [])];
		const [[dx, dy], length] = [direction(from, to), distance(from, to)];
		const isOver = ([x, y]) => near.some((id) => isInside(this.cells.get(id).cell.outline, x, y));
		return ![
			.3,
			length / 2,
			length - .3
		].every((along) => [.2, WALKWAY_REACH].every((out) => isOver([from[0] + dx * along - dy * out, from[1] + dy * along + dx * out])));
	}
	shuffled(all) {
		return all.map((one) => ({
			one,
			by: this.rng()
		})).sort((a, b) => a.by - b.by).map(({ one }) => one);
	}
	/** Every way from one room to another, by their ids: through walls, up stairs and along walkways. */
	links(without) {
		const name = (floor, cell) => {
			const room = this.in(floor, cell);
			return typeof room === "object" ? room.id : "";
		};
		return [
			...this.openings.filter((one) => one !== without && one.kind !== "open").map(({ floor, between: [one, other] }) => [name(floor, one), name(floor, other)]),
			...this.plan.stairs.map(({ bottom, top }) => [name(bottom.floor, bottom.cell), name(top.floor, top.cell)]),
			...this.walkways.flatMap(({ over, kind, doors }) => {
				const ends = doors.map(({ floor, between }) => name(floor, between[0]));
				return [...ends.slice(1).map((end) => [ends[0], end]), ...kind === "outsideStair" ? [[over, ends[0]]] : []];
			})
		];
	}
	reached(links) {
		const next = /* @__PURE__ */ new Map();
		for (const [a, b] of links) {
			next.set(a, [...next.get(a) ?? [], b]);
			next.set(b, [...next.get(b) ?? [], a]);
		}
		const seen = /* @__PURE__ */ new Set([this.rooms.find(({ kind }) => kind === "gateHall").id]);
		for (const here of seen) for (const there of next.get(here) ?? []) seen.add(there);
		return seen;
	}
	/**
	* The door that a room has to lose for it to be reached from another room instead: the one way in to it and to all that
	* hangs from it, which must be none of the topology's own, nor the one door that a spiral stair has there. Nothing if
	* there is no such door.
	*/
	doorToClose(from, to) {
		if (to.place !== null || to.connection !== null) return void 0;
		const before = this.reached(this.links());
		const isStairsOnly = (door) => door.between.some((cell) => {
			const room = this.in(door.floor, cell);
			return typeof room === "object" && room.kind === "stairTower" && this.openings.every((one) => one === door || one.floor !== door.floor || !one.between.includes(cell));
		});
		return this.openings.filter((door) => door.kind !== "open" && door.between.some((cell) => this.in(door.floor, cell) === to) && !isStairsOnly(door)).find((door) => {
			const reached = this.reached(this.links(door));
			if (!reached.has(from.id) || reached.has(to.id)) return false;
			return this.rooms.every(({ id, place, connection }) => reached.has(id) || !before.has(id) || place === null && connection === null);
		});
	}
	imageOf(motion, id) {
		const [u, v] = id.split(":")[1].split(",").map(Number);
		const [a, b] = [(u + v) / 2, (v - u) / 2];
		const [c, d] = [motion.aa * a + motion.ab * b, motion.ba * a + motion.bb * b];
		return `${(c - d) % 2 === 0 ? "main" : "gap"}:${c - d},${c + d}`;
	}
	pointImage(motion, [x, y]) {
		const [a, b] = [(x + y) / 2, (y - x) / 2];
		const [c, d] = [motion.aa * a + motion.ab * b, motion.ba * a + motion.bb * b];
		return [c - d, c + d];
	}
	walkwayImage(motion, { sides, doors, footFirst, ...rest }) {
		const turnsOver = motion.aa * motion.bb - motion.ab * motion.ba < 0;
		const edgeOf = ([p, q]) => {
			const [r, s] = [this.pointImage(motion, p), this.pointImage(motion, q)];
			return turnsOver ? [s, r] : [r, s];
		};
		const moved = sides.map(({ cell, edge }) => ({
			cell: this.imageOf(motion, cell),
			edge: edgeOf(edge)
		}));
		const image = {
			...rest,
			sides: turnsOver ? moved.reverse() : moved,
			footFirst: footFirst !== turnsOver,
			doors: doors.map((door) => ({
				...door,
				between: door.between.map((cell) => this.imageOf(motion, cell)),
				edge: edgeOf(door.edge)
			}))
		};
		const over = rest.over === null ? void 0 : this.in(rest.kind === "outsideStair" || rest.kind === "balcony" ? 1 : rest.floor, image.sides[0].cell);
		return {
			...image,
			over: typeof over === "object" ? over.id : null
		};
	}
	/** Puts a walkway up together with its images, or leaves everything as it was if any of them has no place. How many there are now. */
	put(walkway, isGood) {
		const [walkways, openings, used] = [
			this.walkways,
			this.openings,
			new Set(this.used)
		];
		const before = walkways.length;
		this.walkways = walkways.slice();
		const done = /* @__PURE__ */ new Set();
		for (const motion of this.motions) {
			const image = this.walkwayImage(motion, walkway);
			const key = image.sides.map(({ cell, edge: [[x, y]] }) => `${cell} ${x.toFixed(2)} ${y.toFixed(2)}`).sort().join();
			if (done.has(key)) continue;
			done.add(key);
			if (image.sides.some(({ cell }) => [-1, 0].some((down) => this.used.has(`${image.floor + down} ${cell}`))) || !isGood(image) || !this.join(image)) {
				[this.walkways, this.openings] = [walkways, openings];
				this.used.clear();
				for (const one of used) this.used.add(one);
				return 0;
			}
			this.walkways.push(image);
			for (const { cell } of image.sides) for (let floor = image.kind === "outsideStair" ? 1 : image.floor; floor <= image.floor; floor++) this.used.add(`${floor} ${cell}`);
		}
		return this.walkways.length - before;
	}
	/** Closes the doors that would leave a new way round. Whether that could be done. */
	join({ kind, over, doors }) {
		const roomOf = ({ floor, between }) => this.in(floor, between[0]);
		const from = kind === "outsideStair" ? this.rooms.find(({ id }) => id === over) : roomOf(doors[0]);
		for (const door of kind === "outsideStair" ? doors : doors.slice(1)) {
			const to = roomOf(door);
			if (to === from) continue;
			const lost = this.doorToClose(from, to);
			if (!lost) return false;
			this.openings = this.openings.filter((one) => one !== lost);
		}
		return true;
	}
	/** Whether a gallery could have a door here into the room behind the wall. */
	canHaveDoor(floor, { cell, side }) {
		const there = this.in(floor, side.beyond);
		return side.length > .99 && this.isIndoors(there) && there.floor === floor && !STAIRS.includes(there.kind) && there.kind !== "topRoom" && !this.openingAt(floor, cell, side.beyond);
	}
	doorIn(floor, { cell, side: { from, to, beyond } }, kind = "doorway") {
		return {
			floor,
			kind,
			between: [beyond, cell],
			edge: [from, to]
		};
	}
	lineHalls(most) {
		const halls = this.shuffled(this.rooms.filter(({ kind, floorsHigh, cells, purpose }) => floorsHigh > 1 && cells.length >= 6 && [
			"greatHall",
			"gateHall",
			"chamber",
			"destinationRoom"
		].includes(kind) && purpose !== "chapel"));
		halls.sort((a, b) => b.cells.length * b.floorsHigh - a.cells.length * a.floorsHigh);
		let left = most;
		for (const hall of halls) {
			if (left <= 0) break;
			if (this.walkways.some(({ over }) => over === hall.id)) continue;
			left -= this.lineHall(hall);
		}
	}
	/** A gallery in a hall, with a door into a room if it is for that one. */
	lineHall(hall, only) {
		const floor = hall.floor + 1;
		const own = new Set(hall.cells);
		const rings = this.ringsOf(hall.cells).sort((a, b) => b.length - a.length);
		const [ring] = rings;
		const isRound = rings.length === 1 && this.breadthOf(hall.cells) >= 3 && ring.every((step) => step.side.length > .99 && !this.isPinched(floor, step));
		const isGood = ({ sides }) => sides.every(({ cell }) => own.has(cell) || this.motions.length > 1);
		const make = (steps, doors, isRing) => ({
			id: "",
			kind: "gallery",
			over: hall.id,
			floor,
			sides: steps.map(({ cell, side: { from, to } }) => ({
				cell,
				edge: [from, to]
			})),
			isRing,
			footFirst: true,
			doors
		});
		const tryStretch = (steps, isRing) => {
			const able = this.shuffled(steps.filter((step) => this.canHaveDoor(floor, step) && (!only || this.in(floor, step.side.beyond) === only)));
			const isOwn = (step) => {
				const { place, connection } = this.in(floor, step.side.beyond);
				return place === null && connection === null;
			};
			able.sort((a, b) => Number(isOwn(a)) - Number(isOwn(b)));
			for (const first of able.slice(0, 4)) {
				const from = this.in(floor, first.side.beyond);
				for (const second of able) {
					if (this.in(floor, second.side.beyond) === from || !isOwn(second) || distance(first.side.from, second.side.from) < 3) continue;
					const put = this.put(make(steps, [this.doorIn(floor, first), this.doorIn(floor, second)], isRing), isGood);
					if (put) return put;
				}
			}
			for (const first of able.slice(0, 4)) {
				const put = this.put(make(steps, [this.doorIn(floor, first)], isRing), isGood);
				if (put) return put;
			}
			return 0;
		};
		if (isRound && !only && (hall.cells.length > 12 || this.rng() < .6)) {
			const put = tryStretch(ring, true);
			if (put) return put;
		}
		const count = ring.length;
		const stretches = ring.flatMap((_, start) => [
			6,
			5,
			4,
			3,
			2
		].filter((size) => size < count - 2).map((size) => Array.from({ length: size }, (_, k) => ring[(start + k) % count]))).filter((steps) => {
			const sides = steps.map(({ cell, side: { from, to } }) => ({
				cell,
				edge: [from, to]
			}));
			const turns = sides.slice(1).map((side, i) => turnAt$1(sides[i], side));
			const [before, after] = [ring[(ring.indexOf(steps[0]) + count - 1) % count], ring[(ring.indexOf(steps.at(-1)) + 1) % count]];
			const isStop = (one, next) => turnAt$1({
				cell: "",
				edge: [one.side.from, one.side.to]
			}, {
				cell: "",
				edge: [next.side.from, next.side.to]
			}) > 1;
			return steps.every((step) => step.side.length > .99 && !this.isPinched(floor, step)) && turns.every((turn) => Math.abs(turn) < .1 || turn > 1) && turns.filter((turn) => turn > 1).length <= 1 && isStop(before, steps[0]) && isStop(steps.at(-1), after);
		});
		const straightFirst = this.shuffled(stretches).sort((a, b) => b.length - a.length);
		for (const steps of only ? straightFirst : straightFirst.slice(0, 12)) {
			const put = tryStretch(steps, false);
			if (put) return put;
		}
		return 0;
	}
	/** The side of the largest square of cells inside a room. */
	breadthOf(cells) {
		const places = new Set(cells.map((id) => {
			const [u, v] = id.split(":")[1].split(",").map(Number);
			return `${(u + v) / 2},${(v - u) / 2}`;
		}));
		const holds = (key, size) => {
			const [a, b] = key.split(",").map(Number);
			return Array.from({ length: size * size }, (_, i) => `${a + Math.floor(i / size)},${b + i % size}`).every((one) => places.has(one));
		};
		let breadth = 1;
		while ([...places].some((key) => holds(key, breadth + 1))) breadth++;
		return breadth;
	}
	/** Whether there is nothing over a floor of a cell. The piers of a bridge high up come down past all that is under it. */
	isUnderSky(floor, cell) {
		return this.plan.floors.every((layout) => layout.floor <= floor || this.in(layout.floor, cell) === void 0);
	}
	/** Whether a cell is open air on a floor, with nothing close under it or over it. */
	isAiry(floor, cell) {
		const isOpen = (on) => {
			const there = this.in(on, cell);
			return there === void 0 || typeof there === "object" && there.kind === "courtyard";
		};
		return this.in(floor, cell) === void 0 && this.isUnderSky(floor, cell) && [floor - 1, floor - 2].every((on) => on < 1 || isOpen(on));
	}
	isNearGate(floor, [x, y]) {
		return floor <= 4 && this.plan.gates.some(({ edge: [p, q] }) => Math.hypot(x - (p[0] + q[0]) / 2, y - (p[1] + q[1]) / 2) < FROM_GATE);
	}
	hangBalconies(most) {
		const middleOf = ({ side: { from, to } }) => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
		const found = this.rooms.filter((room) => !room.openToSky && !room.purpose && room.floor > 1 && !STAIRS.includes(room.kind)).flatMap((room) => {
			return this.ringsOf(room.cells).flat().flatMap(({ cell, side }) => {
				const { beyond, from } = side;
				if (beyond === void 0 || side.length < 1.5 || !this.isAiry(room.floor, beyond)) return [];
				const i = this.cells.get(beyond).sides.findIndex((one) => one.beyond === cell && distance(one.to, from) < 1e-6);
				const step = {
					cell: beyond,
					i,
					side: this.cells.get(beyond).sides[i]
				};
				if (this.isPinched(room.floor, step)) return [];
				const isOverCourt = typeof this.in(1, beyond) === "object";
				return [{
					room,
					step,
					worth: this.rng() + (isOverCourt ? .5 : 0) + ([
						"topRoom",
						"destinationRoom",
						"greatHall"
					].includes(room.kind) ? .35 : 0) - (room.kind === "corridor" ? .3 : 0)
				}];
			});
		}).sort((a, b) => b.worth - a.worth);
		let left = most;
		for (const { room, step } of found) {
			if (left <= 0) break;
			const middle = middleOf(step);
			if (this.isNearGate(room.floor, middle)) continue;
			const isNear = ({ kind, floor, sides }) => (kind === "balcony" || kind === "outsideStair") && Math.abs(floor - room.floor) < 2 && sides.some(({ edge: [p, q] }) => Math.hypot(middle[0] - (p[0] + q[0]) / 2, middle[1] - (p[1] + q[1]) / 2) < BALCONIES_APART);
			if (this.walkways.some(isNear)) continue;
			const steps = this.widen(room, step);
			const over = this.in(1, step.cell);
			left -= this.put({
				id: "",
				kind: "balcony",
				over: typeof over === "object" ? over.id : null,
				floor: room.floor,
				isRing: false,
				footFirst: true,
				sides: steps.map(({ cell, side: { from, to } }) => ({
					cell,
					edge: [from, to]
				})),
				doors: [this.doorIn(room.floor, step)]
			}, ({ sides, floor, doors }) => sides.every(({ cell }) => this.isAiry(floor, cell)) && this.isIndoors(this.in(floor, doors[0].between[0])) && !this.openingAt(floor, ...doors[0].between));
		}
	}
	/** A balcony's walls: its door's, and now and then those to either side of it, as far as they are the same room's and run straight on. */
	widen(room, step) {
		const wanted = this.rng() < .45 ? 1 : 3;
		const steps = [step];
		if (wanted === 1) return steps;
		const isOpen = (cell) => this.in(room.floor, cell) !== room;
		const goesOn = (one, next) => next.side.length > 1.5 && Math.abs(turnAt$1({
			cell: "",
			edge: [one.side.from, one.side.to]
		}, {
			cell: "",
			edge: [next.side.from, next.side.to]
		})) < .1 && this.in(room.floor, next.side.beyond) === room && this.isAiry(room.floor, next.cell) && !this.openingAt(room.floor, next.cell, next.side.beyond) && !this.isPinched(room.floor, next);
		const after = this.stepAfter(step, isOpen);
		if (goesOn(step, after)) steps.push(after);
		const [dx, dy] = direction(step.side.from, step.side.to);
		for (const cell of [step.cell, ...this.cells.get(step.cell).sides.flatMap(({ beyond }) => beyond && isOpen(beyond) ? [beyond] : [])]) {
			const before = this.cells.get(cell).sides.findIndex(({ from, to }) => {
				const [ex, ey] = direction(from, to);
				return distance(to, step.side.from) < 1e-6 && ex * dx + ey * dy > .99;
			});
			if (before < 0) continue;
			const one = {
				cell,
				i: before,
				side: this.cells.get(cell).sides[before]
			};
			if (goesOn(step, one)) steps.unshift(one);
			break;
		}
		return steps;
	}
	climbCourts(most) {
		let left = most;
		const courts = this.shuffled(this.rooms.filter(({ kind }) => kind === "courtyard"));
		/** Whether a stair can stand against a wall, up to a floor: stone or rooms behind it with no way through, and air over it. */
		const isBare = (floor, { cell, side }) => side.length > 1.5 && Array.from({ length: floor - 1 }, (_, i) => i + 1).every((on) => this.isBuilt(on, side.beyond) && !this.openingAt(on, cell, side.beyond) && (on === 1 || this.in(on, cell) === void 0)) && this.in(floor, cell) === void 0 && this.isUnderSky(floor, cell);
		/** Whether there is space to walk past one there. */
		const canPass = (court, { cell, i, side: { from, to } }) => {
			const [[dx, dy], length] = [direction(from, to), distance(from, to)];
			const near = [cell, ...this.cells.get(cell).sides.flatMap(({ beyond }) => beyond !== void 0 && this.in(1, beyond) === court ? [beyond] : [])];
			const { sides } = this.cells.get(cell);
			const [before, after] = [sides[(i + sides.length - 1) % sides.length], sides[(i + 1) % sides.length]].map(({ beyond }) => this.in(1, beyond) === court ? .3 : -.1);
			return [
				-before,
				length / 2,
				length + after
			].every((along) => {
				const [x, y] = [from[0] + dx * along - dy * 1.4700000000000002, from[1] + dy * along + dx * 1.4700000000000002];
				return near.some((id) => isInside(this.cells.get(id).cell.outline, x, y));
			});
		};
		for (const court of courts) {
			if (left <= 0) break;
			if (this.plan.arches.some(({ over, cells }) => over === "court" && cells.some((cell) => this.in(1, cell) === court))) continue;
			const found = this.ringsOf(court.cells).flatMap((ring) => ring.flatMap((end, at) => [2, 3].flatMap((floor) => [true, false].flatMap((footFirst) => {
				const there = this.in(floor, end.side.beyond);
				if (typeof there !== "object" || there.floor !== floor || STAIRS.includes(there.kind) || there.place !== null || there.connection !== null || !isBare(floor, end) || !canPass(court, end) || this.isPinched(1, end)) return [];
				if (there.openToSky && there.kind !== "wallWalk" || this.openingAt(floor, end.cell, end.side.beyond)) return [];
				const door = this.doorIn(floor, end, there.openToSky ? "arcade" : "doorway");
				const steps = [end];
				const count = ring.length;
				const onwards = ring[(at + (footFirst ? 1 : count - 1)) % count];
				if (this.openingAt(1, onwards.cell, onwards.side.beyond)) return [];
				for (let k = 1; k < Math.min(8, count - 1); k++) {
					const next = ring[(at + (footFirst ? -k : k) + count * 2) % count];
					const last = steps.at(-1);
					const asSide = ({ cell, side: { from, to } }) => ({
						cell,
						edge: [from, to]
					});
					const turn = footFirst ? turnAt$1(asSide(next), asSide(last)) : turnAt$1(asSide(last), asSide(next));
					if (!isBare(floor, next) || !canPass(court, next) || this.isPinched(1, next) || this.openingAt(floor, next.cell, next.side.beyond) || !(Math.abs(turn) < .1 || Math.abs(turn - Math.PI / 2) < .1)) break;
					steps.push(next);
					const sides = (footFirst ? [...steps].reverse() : steps).map(asSide);
					const stair = {
						id: "",
						kind: "outsideStair",
						over: court.id,
						floor,
						sides,
						isRing: false,
						footFirst,
						doors: [door]
					};
					if (stairDeck(stair).spare >= BEFORE_FOOT) return [stair];
				}
				return [];
			}))));
			const order = this.shuffled(found).sort((a, b) => b.floor - a.floor);
			for (const stair of order.slice(0, 24)) {
				const put = this.put(stair, ({ sides }) => sides.every(({ cell }) => {
					const there = this.in(1, cell);
					return typeof there === "object" && there.kind === "courtyard";
				}));
				if (!put) continue;
				left -= put;
				break;
			}
		}
	}
	layCloisters(most) {
		if (most === 0) return;
		const place = (id) => {
			const [u, v] = id.split(":")[1].split(",").map(Number);
			return [(u + v) / 2, (v - u) / 2];
		};
		const idAt = (a, b) => `${(a - b) % 2 === 0 ? "main" : "gap"}:${a - b},${a + b}`;
		const underArches = new Set(this.plan.arches.flatMap(({ cells }) => cells));
		/** Whether there is nothing over the court here for two storeys over a cloister's roof but, at most, a bridge far overhead. */
		const isOpen = (id) => !underArches.has(id) && [2, 3].every((floor) => this.in(floor, id) === void 0);
		const found = this.rooms.filter(({ kind, cells }) => kind === "courtyard" && !this.plan.stairwells.some((well) => cells.includes(well.cells[4]))).flatMap((court) => {
			const open = new Set(court.cells.filter(isOpen).map((id) => place(id).join()));
			const all = [];
			for (const id of court.cells) {
				const [a, b] = place(id);
				for (let deep = 3; deep <= 6; deep++) for (let wide = 3; wide <= 6; wide++) {
					if (!Array.from({ length: deep * wide }, (_, i) => `${a + Math.floor(i / wide)},${b + i % wide}`).every((key) => open.has(key))) continue;
					all.push({
						court,
						corner: [a, b],
						size: [deep, wide],
						worth: Math.min(deep, wide) * 3 + Math.max(deep, wide) + this.rng()
					});
				}
			}
			return all;
		}).sort((a, b) => b.worth - a.worth);
		let left = most;
		for (const { court, corner: [a, b], size: [deep, wide] } of found) {
			if (left <= 0) break;
			const cells = Array.from({ length: deep * wide }, (_, i) => idAt(a + Math.floor(i / wide), b + i % wide));
			const images = [...new Map(this.motions.map((motion) => {
				const image = cells.map((id) => this.imageOf(motion, id));
				return [image.slice().sort().join(), image];
			})).values()];
			if (new Set(images.flat()).size !== images.length * cells.length || !images.every((image) => {
				const own = this.in(1, image[0]);
				return typeof own === "object" && own.kind === "courtyard" && image.every((id) => this.in(1, id) === own && isOpen(id));
			})) continue;
			if (this.rooms.every(({ id }) => id !== court.id)) continue;
			for (const image of images) this.layCloister(image, deep, wide);
			left -= images.length;
		}
	}
	/** `cells` are in rows of `wide`. */
	layCloister(cells, deep, wide) {
		const court = this.in(1, cells[0]);
		const isEdge = (i) => i < wide || i >= (deep - 1) * wide || i % wide === 0 || i % wide === wide - 1;
		const walk = new Set(cells.filter((_, i) => isEdge(i)));
		const garth = new Set(cells.filter((_, i) => !isEdge(i)));
		const n = this.cloisters.length + 1;
		const own = {
			...court,
			id: `cloister-${n}`,
			kind: "cloister",
			openToSky: false,
			cells: [...walk]
		};
		const garden = {
			...court,
			id: `courtyard-garth-${n}`,
			cells: [...garth]
		};
		const rest = court.cells.filter((id) => !walk.has(id) && !garth.has(id));
		const pieces = [];
		const seen = /* @__PURE__ */ new Set();
		for (const first of rest) {
			if (seen.has(first)) continue;
			const group = [first];
			seen.add(first);
			for (const id of group) for (const { floor, between } of this.openings) {
				if (floor !== 1 || !between.includes(id)) continue;
				const other = between[0] === id ? between[1] : between[0];
				if (rest.includes(other) && !seen.has(other)) {
					seen.add(other);
					group.push(other);
				}
			}
			let part = pieces.length + 1;
			while (part > 1 && [...this.rooms, ...pieces].some(({ id }) => id === `${court.id}-${part}`)) part++;
			pieces.push({
				...court,
				id: part === 1 ? court.id : `${court.id}-${part}`,
				cells: group
			});
		}
		this.rooms = [
			...this.rooms.filter((room) => room !== court),
			own,
			garden,
			...pieces
		];
		this.fill();
		const across = (i, by) => [cells[i], cells[i + by]];
		const [midA, midB] = [Math.floor((deep - 1) / 2) * wide, Math.floor((wide - 1) / 2)];
		const ways = [
			across(midB, wide),
			across((deep - 2) * wide + midB, wide),
			across(midA, 1),
			across(midA + wide - 2, 1)
		];
		this.openings = this.openings.flatMap((opening) => {
			const { floor, between: [one, other] } = opening;
			if (floor !== 1 || opening.kind !== "open" || !walk.has(one) && !walk.has(other) || walk.has(one) && walk.has(other)) return [opening];
			if (!garth.has(one) && !garth.has(other)) return [{
				...opening,
				kind: "arcade"
			}];
			return ways.some((way) => way.includes(one) && way.includes(other)) ? [{
				...opening,
				kind: "arcade"
			}] : [];
		});
		this.cloisters.push({
			id: `cloister-${n}`,
			walk: own.id,
			garth: garden.id
		});
	}
};
/** The ways through walls that are only on walkways, for whoever reads a plan as it is built. */
var walkwayDoors = ({ walkways }) => walkways.flatMap(({ doors }) => doors);
// ../edsaperia/castle/src/castle/wells.ts
var known$8 = /* @__PURE__ */ new WeakMap();
/** The same plan with each stairwell's rooms made one, and the doors of its walkways among its openings. A plan without either is given back as it is. */
function withOpenWells(plan) {
	if (plan.stairwells.length + plan.walkways.length === 0) return plan;
	const before = known$8.get(plan);
	if (before) return before;
	const gone = /* @__PURE__ */ new Set();
	const made = [];
	/** What the rooms that are gone are part of now, for the ways of a critical route. */
	const nowIn = /* @__PURE__ */ new Map();
	/** The landings that were cells of longer corridors, by floor and cell. */
	const cutOff = /* @__PURE__ */ new Set();
	for (const { cells, landings, from, to, isMagic } of plan.stairwells) {
		const all = new Set(cells);
		const storeys = plan.rooms.filter(({ kind, cells: own }) => kind === "stairwell" && all.has(own[0]));
		const doors = landings.map((cell, i) => plan.rooms.find((room) => room.floor === from + i && room.cells.includes(cell)));
		/** Takes a landing's room away. Of a longer corridor only the landing goes, and the rest of it stays. */
		const takeLanding = (door, i) => {
			const own = made.find(({ id }) => id === door.id) ?? door;
			if (own.cells.length > 1) {
				cutOff.add(`${from + i} ${landings[i]}`);
				const rest = {
					...own,
					cells: own.cells.filter((cell) => cell !== landings[i])
				};
				if (own === door) made.push(rest);
				else made[made.indexOf(own)] = rest;
			}
			gone.add(door);
		};
		const { id, connection } = storeys.find(({ floor }) => floor === from);
		storeys.forEach((room) => gone.add(room));
		if (!isMagic) {
			doors.forEach(takeLanding);
			for (const room of [...storeys, ...doors.filter(({ cells: own }) => own.length === 1)]) nowIn.set(room.id, id);
			made.push({
				id,
				kind: "stairwell",
				floor: from,
				floorsHigh: to - from + 1,
				openToSky: false,
				cells: [...cells],
				place: null,
				connection
			});
		} else if (from === 1) {
			takeLanding(doors[0], 0);
			made.push({
				id,
				kind: "courtyard",
				floor: 1,
				floorsHigh: 1,
				openToSky: true,
				cells: [...cells],
				place: null,
				connection
			});
		}
	}
	const openings = plan.openings.map((one) => one.kind === "open" && one.between.some((cell) => cutOff.has(`${one.floor} ${cell}`)) ? {
		...one,
		kind: "arcade"
	} : one);
	const joined = {
		...plan,
		rooms: [...plan.rooms.filter((room) => !gone.has(room)), ...made],
		openings: [...openings, ...walkwayDoors(plan)],
		...plan.critical ? { critical: renamed(plan.critical, nowIn) } : {}
	};
	known$8.set(plan, joined);
	known$8.set(joined, joined);
	return joined;
}
/** What a castle gave of its critical route, with the rooms' names as they are now. */
function renamed({ stops, ways, forks, waysOut, meetings, places }, nowIn) {
	const own = (id) => nowIn.get(id) ?? id;
	const all = (ids) => ids.map(own).filter((id, i, list) => id !== list[i - 1]);
	const way = (one) => ({
		...one,
		rooms: all(one.rooms)
	});
	const door = (one) => one ? {
		...one,
		room: own(one.room)
	} : one;
	return {
		...places ? { places: places.map((one) => one.given ? {
			...one,
			rooms: all(one.rooms),
			by: one.by.map((use) => ({
				...use,
				in: door(use.in),
				out: door(use.out)
			})),
			offers: {
				...one.offers,
				overlookedFrom: all(one.offers.overlookedFrom)
			},
			...one.under ? { under: {
				...one.under,
				room: own(one.under.room)
			} } : {}
		} : one) } : {},
		stops: stops.map((one) => one.given ? {
			...one,
			room: own(one.room)
		} : one),
		ways: ways.map((one) => one.given ? {
			...way(one),
			...one.second?.given ? { second: way(one.second) } : {}
		} : one),
		forks: forks.map((one) => ({
			...one,
			room: own(one.room),
			take: {
				...one.take,
				room: own(one.take.room)
			},
			not: one.not.map((other) => ({
				...other,
				room: own(other.room)
			}))
		})),
		waysOut: waysOut.map((one) => ({
			...way(one),
			from: own(one.from)
		})),
		meetings: meetings.map((one) => ({
			...one,
			room: own(one.room)
		}))
	};
}
/** Whether a cell is a landing of a stairwell in the open, which stands on nothing. */
function isLanding(plan, floor, cell) {
	return plan.stairwells.some(({ isMagic, landings, from }) => isMagic && landings[floor - from] === cell);
}
// ../edsaperia/castle/src/castle/storeys.ts
var CLEAR$5 = { kind: "clear" };
var WALL = {
	kind: "wall",
	opening: null
};
var isRoom = (filling) => typeof filling === "object";
/** A room with a ceiling. */
var isIndoors = (filling) => isRoom(filling) && !filling.openToSky;
/** Stone, or a room inside stone: what has walls and carries a roof. */
var isBuilt = (filling) => filling === "solid" || isIndoors(filling);
/** A corner of the plan as text, for places that are worked out in more ways than one. */
var pointKey = ([x, y]) => `${Math.round(x * 1e3)},${Math.round(y * 1e3)}`;
var samePoint = (p, q) => distance(p, q) < 1e-6;
var isEdge = ([p, q], { from, to }) => samePoint(p, from) && samePoint(q, to) || samePoint(p, to) && samePoint(q, from);
/** A place, and eight round it. */
var ROUND$2 = [
	[0, 0],
	[1, 1],
	[1, -1],
	[-1, 1],
	[-1, -1],
	[1, 0],
	[0, 1],
	[-1, 0],
	[0, -1]
];
/** The side that steps go down from, and the opposite one. */
function stepsFrom({ sides, centre: [x, y] }, edge) {
	const opposite = edge.map(([ex, ey]) => [2 * x - ex, 2 * y - ey]);
	return {
		door: sides.find((side) => isEdge(edge, side)),
		foot: sides.find((side) => isEdge(opposite, side))
	};
}
var Storeys = class {
	raised;
	towers;
	grilles;
	/** The plan, with each open stairwell made one room. */
	plan;
	cells;
	/** The highest floor with anything on it. Bare towers and the top room's height can go past the plan's floors. */
	highest;
	/** The lowest: 1, or below that in a castle with rooms below ground. */
	lowest;
	/** The cells of sunken halls, by id. */
	sunken;
	/** What fills each cell, by floor and then by cell: asked millions of times for a castle, so it makes no keys. */
	fillings = /* @__PURE__ */ new Map();
	fill(floor, cell, filling) {
		let onFloor = this.fillings.get(floor);
		if (!onFloor) this.fillings.set(floor, onFloor = /* @__PURE__ */ new Map());
		onFloor.set(cell, filling);
	}
	openings = /* @__PURE__ */ new Map();
	cuts;
	/** The cells over a river or a gorge, inside the walls and out, where there is no ground. */
	channel;
	/** Where a flight in the open leaves or reaches a landing, as `floor landing cell`. */
	flightEnds = /* @__PURE__ */ new Set();
	/** What has been found to stand on each side, by floor. */
	stands = /* @__PURE__ */ new Map();
	/** `raised` gives a room more floors of height than the plan does, `towers` adds solid storeys, as [floor, cell], and `grilles` ways to see through. */
	constructor(whole, raised = /* @__PURE__ */ new Map(), towers = [], grilles = []) {
		this.raised = raised;
		this.towers = towers;
		this.grilles = grilles;
		const plan = this.plan = withOpenWells(whole);
		this.cuts = plan.floors[0].cuts;
		this.cells = planCellsOf(this.cuts);
		const { angle, halfWidth } = plan.channel ?? {
			angle: 0,
			halfWidth: 0
		};
		this.channel = new Set([...this.cells.values()].filter(({ centre: [x, y] }) => Math.abs(y * Exact.cos(angle) - x * Exact.sin(angle)) < halfWidth).map(({ id }) => id));
		for (const { floor, solid } of plan.floors) for (const cell of solid) this.fill(floor, cell, "solid");
		for (const [floor, cell] of towers) this.fill(floor, cell, "solid");
		let highest = Math.max(plan.floors.length, ...towers.map(([floor]) => floor));
		for (const room of plan.rooms) {
			const floorsHigh = room.floorsHigh + (raised.get(room.id) ?? 0);
			highest = Math.max(highest, room.floor + floorsHigh - 1);
			for (let i = 0; i < floorsHigh; i++) for (const cell of room.cells) this.fill(room.floor + i, cell, room);
		}
		this.highest = highest;
		this.lowest = plan.underground?.lowest ?? 1;
		this.sunken = new Map((plan.underground?.sunkenHalls ?? []).flatMap(({ room, depth, steps }) => plan.rooms.find(({ id }) => id === room).cells.map((id) => {
			const edge = steps.find(({ cell }) => cell === id)?.edge;
			return [id, {
				depth,
				steps: edge && stepsFrom(this.cells.get(id), edge)
			}];
		})));
		for (const { kind, bottom, top, over } of plan.stairs) {
			if (kind !== "flight") continue;
			for (const [{ floor, cell }, beside] of [[bottom, over[0]], [top, over.at(-1)]]) this.flightEnds.add(`${floor} ${cell} ${beside}`);
		}
		for (const opening of plan.openings) {
			const [one, other] = opening.between;
			this.openings.set(`${opening.floor} ${one} ${other}`, opening).set(`${opening.floor} ${other} ${one}`, opening);
		}
	}
	at(floor, cell) {
		if (cell === void 0) return void 0;
		return this.fillings.get(floor)?.get(cell) ?? (floor < 1 && this.lowest < 1 && this.cells.has(cell) && !this.channel.has(cell) ? "solid" : void 0);
	}
	/** Which floor someone is on, by the height of their feet over the plan's ground. The floor of a sunken hall is the ground floor's. */
	floorAt(feet, cell) {
		const floor = Math.floor(feet / FLOOR$3 + .2) + 1;
		return floor === 0 && cell !== void 0 && this.sunken.has(cell) ? 1 : floor;
	}
	/** What is round someone whose feet are at a place in the drawing's coordinates. */
	under(x, y, z) {
		const cell = this.cellAt(x, -z);
		return this.at(this.floorAt(y, cell), cell);
	}
	/** How far a room's floor is under the level of its storey. */
	dropOf({ floor, cells }) {
		return floor === 1 ? this.sunken.get(cells[0])?.depth ?? 0 : 0;
	}
	/** The cells of a room's floor that lie level: all of them, but for those with steps down into a sunken hall. */
	levelCells({ floor, cells }) {
		return floor === 1 && this.sunken.has(cells[0]) ? cells.filter((id) => !this.sunken.get(id).steps) : cells;
	}
	/** What stands on the sides of a level floor: as `standing`, but that the steps down into a sunken hall are a way in at their foot, and a wall along their sides. */
	roundFloor(floor, cell, side) {
		const steps = floor === 1 && side.beyond !== void 0 ? this.sunken.get(side.beyond)?.steps : void 0;
		if (!steps || !this.sunken.has(cell) || this.standing(floor, cell, side).kind !== "clear") return this.standing(floor, cell, side);
		return isEdge([steps.foot.from, steps.foot.to], side) ? {
			kind: "wall",
			opening: "arcade"
		} : WALL;
	}
	/** Whether there is a room right under the ground at a place, or within a little of it. */
	isOverRoom([x, y], near = .1) {
		return this.lowest < 1 && ROUND$2.some(([dx, dy]) => this.fillings.get(0)?.has(`${this.cellAt(x + dx * near, y + dy * near)}`) === true);
	}
	/** The highest floor a room rises to here. */
	topFloorOf(room, cell) {
		let floor = room.floor;
		while (this.at(floor + 1, cell) === room) floor++;
		return floor;
	}
	grille(floor, one, side) {
		return this.grilles.find((grille) => grille.floor === floor && grille.between.includes(one) && isEdge(grille.edge, side));
	}
	opening(floor, one, other) {
		return this.openings.get(`${floor} ${one} ${other}`);
	}
	isGate(floor, side) {
		return this.plan.gates.some((gate) => floor === gate.floor && isEdge(gate.edge, side));
	}
	/** What stands on one of a cell's own sides. */
	standing(floor, cell, side) {
		let known = this.stands.get(side);
		if (!known) this.stands.set(side, known = []);
		return known[floor] ??= this.findStanding(floor, cell, side);
	}
	findStanding(floor, cell, side) {
		const [here, there] = [this.at(floor, cell), this.at(floor, side.beyond)];
		if (here === there || here === "solid") return CLEAR$5;
		if (this.isGate(floor, side)) return {
			kind: "wall",
			opening: "gate"
		};
		const opening = this.opening(floor, cell, side.beyond);
		const isWay = opening !== void 0 && isEdge(opening.edge, side);
		if (this.isWayUnder(floor, cell, side)) return {
			kind: "wall",
			opening: "doorway"
		};
		if (isBuilt(here) || isBuilt(there)) {
			if (!isWay) {
				const grille = this.grille(floor, cell, side);
				return grille ? {
					kind: "wall",
					opening: grille.way
				} : WALL;
			}
			if (opening.kind !== "arcade") return {
				kind: "wall",
				opening: "doorway"
			};
			return {
				kind: "wall",
				opening: [cell, side.beyond].some((id) => this.hasSharpEnd(id, side)) ? "narrowArcade" : "arcade"
			};
		}
		if (floor === 1 && isRoom(here) && there === void 0 && this.isOverChannel(side.beyond)) return { kind: "parapet" };
		if (!isRoom(here) || here.kind === "courtyard" || isWay || this.flightEnds.has(`${floor} ${cell} ${side.beyond}`)) return CLEAR$5;
		if (isRoom(there) || here.kind === "wallWalk" && this.isInside(side.beyond)) return { kind: "parapet" };
		return { kind: "battlements" };
	}
	/** Whether the secret passage leaves by one of a cell's own sides. */
	isWayUnder(floor, cell, side) {
		const way = this.plan.underground?.wayUnder;
		return !!way && floor === 0 && way.cell === cell && isEdge(way.edge, side);
	}
	isOverChannel(cell) {
		return cell !== void 0 && this.channel.has(cell);
	}
	/** Whether a cell has a corner sharper than a right angle at either end of one of its sides, as beside an octagon. */
	hasSharpEnd(id, side) {
		const { sides } = this.cells.get(id);
		return sides.some(({ from: at, to }, i) => {
			const { from } = sides[(i + sides.length - 1) % sides.length];
			const isEnd = samePoint(at, side.from) || samePoint(at, side.to);
			const [ax, ay, bx, by] = [
				from[0] - at[0],
				from[1] - at[1],
				to[0] - at[0],
				to[1] - at[1]
			];
			const angle = Exact.atan2(bx * ay - by * ax, ax * bx + ay * by);
			return isEnd && angle > 0 && angle < 1.2;
		});
	}
	/** Whether a cell is within the curtain wall: something of the castle is there on some floor. */
	isInside(cell) {
		for (let floor = 1; floor <= this.plan.floors.length; floor++) if (this.at(floor, cell) !== void 0) return true;
		return false;
	}
	/** The cell over a place in plan, if the grid reaches that far. */
	cellAt(x, y) {
		return cellAt(this.cuts, this.cells, x, y);
	}
};
// ../edsaperia/castle/src/castle/insideWalls.ts
var wallKey$1 = (from, to) => [pointKey(from), pointKey(to)].sort().join(" ");
/** Every hollow wall of a storey. `isTaken` says that something is set into a side of a cell's wall, such as a door that leads nowhere. */
function hollowWalls(storeys, floor, isTaken = () => false) {
	const walls = /* @__PURE__ */ new Map();
	const broken = /* @__PURE__ */ new Set();
	for (const [id, { sides }] of storeys.cells) {
		const room = storeys.at(floor, id);
		if (!isIndoors(room)) continue;
		sides.forEach((side, i) => {
			const stands = storeys.standing(floor, id, side);
			const key = wallKey$1(side.from, side.to);
			if (stands.kind !== "wall") return;
			const beyond = side.beyond === void 0 ? void 0 : storeys.cells.get(side.beyond);
			const there = storeys.at(floor, side.beyond);
			const same = beyond?.sides.findIndex((other) => wallKey$1(other.from, other.to) === key) ?? -1;
			if (stands.opening || isTaken(id, i) || isIndoors(there) && (same < 0 || isTaken(side.beyond, same))) {
				broken.add(key);
				return;
			}
			const [dx, dy] = [side.to[0] - side.from[0], side.to[1] - side.from[1]];
			const long = Math.hypot(dx, dy);
			const own = {
				room: room.id,
				cell: id,
				out: [-dy / long, dx / long]
			};
			const known = walls.get(key);
			walls.set(key, known ? {
				...known,
				rooms: [...known.rooms, own]
			} : {
				key,
				from: side.from,
				to: side.to,
				long,
				rooms: [own]
			});
		});
	}
	for (const key of broken) walls.delete(key);
	const at = /* @__PURE__ */ new Map();
	for (const wall of walls.values()) for (const end of [wall.from, wall.to]) at.set(pointKey(end), [...at.get(pointKey(end)) ?? [], wall]);
	return {
		floor,
		walls,
		at
	};
}
var otherEnd = (wall, end) => pointKey(wall.from) === end ? wall.to : wall.from;
var far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The shortest way over corners from one hole to each other hole on its floor, no longer than may be. */
function* waysInside({ walls, at }, hole, holes, most) {
	const first = walls.get(hole.wall);
	if (!first) return;
	const best = /* @__PURE__ */ new Map();
	const open = [first.from, first.to].map((corner) => ({
		corner,
		long: far(hole.at, corner),
		by: first
	}));
	while (open.length) {
		let k = 0;
		for (let i = 1; i < open.length; i++) if (open[i].long < open[k].long) k = i;
		const [step] = open.splice(k, 1);
		const key = pointKey(step.corner);
		if (step.long > most || best.has(key)) continue;
		best.set(key, step);
		for (const wall of at.get(key) ?? []) if (wall !== step.by) open.push({
			corner: otherEnd(wall, key),
			long: step.long + wall.long,
			before: step,
			by: wall
		});
	}
	for (const goal of holes) {
		const wall = walls.get(goal.wall);
		if (!wall || goal === hole || wall === first) continue;
		const [end] = [wall.from, wall.to].flatMap((corner) => {
			const step = best.get(pointKey(corner));
			return step && step.by !== wall ? [{
				step,
				long: step.long + far(corner, goal.at)
			}] : [];
		}).sort((a, b) => a.long - b.long);
		if (!end || end.long > most) continue;
		const corners = [];
		const along = [];
		for (let step = end.step; step; step = step.before) {
			corners.unshift(step.corner);
			along.unshift(step.by);
		}
		yield {
			hole: goal,
			corners,
			along: [...along, wall],
			long: end.long
		};
	}
}
/** How far to the left one turns at a place, between two others: from -π to π. */
function turnAt(from, at, to) {
	const [ax, ay, bx, by] = [
		at[0] - from[0],
		at[1] - from[1],
		to[0] - at[0],
		to[1] - at[1]
	];
	return Exact.atan2(ax * by - ay * bx, ax * bx + ay * by);
}
var nameOf = (turn) => Math.abs(turn) < .42 ? "straight on" : `${Math.abs(turn) > 1.9 ? "sharp " : ""}${turn > 0 ? "left" : "right"}`;
// ../edsaperia/castle/src/castle/askedRooms.ts
var known$7 = /* @__PURE__ */ new WeakMap();
/** Another way that is walked for certain, found as the castle is dressed: `walksOf` has it from then on. */
function walkToo(plan, route) {
	known$7.set(plan, [...walksOf(plan), route]);
}
/**
* Every way through the castle that is walked for certain, cell by cell, which nothing may stand on: the plan's own
* routes, and in a castle that was asked for a critical route, the ways it gave and the ways out. Those can go through any
* room, also one that no path of the plan goes through.
*/
function walksOf(plan) {
	const before = known$7.get(plan);
	if (before) return before;
	const walks = foundWalks(plan);
	known$7.set(plan, walks);
	return walks;
}
/** Has all of those go round one cell of a room, for what is to stand there, if every one of them can, by the room's other cells on that floor. */
function walkRound(plan, { floor, cell }) {
	const own = new Set(plan.rooms.find((room) => room.floor === floor && room.cells.includes(cell))?.cells.filter((one) => one !== cell));
	const next = /* @__PURE__ */ new Map();
	for (const opening of plan.openings) if (opening.floor === floor && opening.between.every((one) => own.has(one))) for (const [a, b] of [opening.between, [...opening.between].reverse()]) next.set(a, [...next.get(a) ?? [], b]);
	const between = (from, to) => {
		const cameFrom = /* @__PURE__ */ new Map([[from, void 0]]);
		for (const at of cameFrom.keys()) for (const there of next.get(at) ?? []) if (!cameFrom.has(there)) cameFrom.set(there, at);
		if (!cameFrom.has(to)) return void 0;
		const way = [];
		for (let at = cameFrom.get(to); at !== void 0 && at !== from; at = cameFrom.get(at)) way.unshift({
			floor,
			cell: at
		});
		return way;
	};
	const walks = [];
	for (const route of walksOf(plan)) {
		const i = route.findIndex((spot) => spot.floor === floor && spot.cell === cell);
		if (i < 0) {
			walks.push(route);
			continue;
		}
		const [before, after] = [route[i - 1], route[i + 1]];
		const round = before?.floor === floor && after?.floor === floor ? between(before.cell, after.cell) : void 0;
		if (!round) return false;
		walks.push([
			...route.slice(0, i),
			...round,
			...route.slice(i + 1)
		]);
	}
	known$7.set(plan, walks);
	return true;
}
function foundWalks(plan) {
	const { critical } = plan;
	if (!critical) return plan.routes;
	const cellsOf = new Map(plan.rooms.map(({ id, floor, floorsHigh, cells }) => [id, cells.flatMap((cell) => Array.from({ length: floorsHigh }, (_, i) => `${floor + i} ${cell}`))]));
	const next = /* @__PURE__ */ new Map();
	const join = (one, other) => {
		for (const [a, b] of [[one, other], [other, one]]) next.set(`${a.floor} ${a.cell}`, [...next.get(`${a.floor} ${a.cell}`) ?? [], b]);
	};
	for (const { floor, between: [one, other] } of plan.openings) join({
		floor,
		cell: one
	}, {
		floor,
		cell: other
	});
	for (const { bottom, top } of plan.stairs) join(bottom, top);
	const taken = new Set(critical.ways.flatMap((way) => way.given ? (way.stretches ?? []).map(({ passage }) => passage) : []));
	for (const { id, from, to } of plan.passages ?? []) if (taken.has(id)) join(from, to);
	/** The shortest way from the first room's door to the last's, through these rooms alone, or if `isAnywhere`, through any but the crown's. */
	const walk = (rooms, isAnywhere = false) => {
		const within = new Set((isAnywhere ? plan.rooms.filter(({ kind }) => kind !== "topRoom").map(({ id }) => id) : rooms).flatMap((id) => cellsOf.get(id) ?? []));
		const ends = new Set(cellsOf.get(rooms.at(-1)) ?? []);
		const cameFrom = new Map((cellsOf.get(rooms[0]) ?? []).map((key) => [key, null]));
		for (const key of cameFrom.keys()) {
			const [floor, cell] = [Number(key.slice(0, key.indexOf(" "))), key.slice(key.indexOf(" ") + 1)];
			if (ends.has(key)) {
				const route = [];
				for (let at = {
					floor,
					cell
				}; at; at = cameFrom.get(`${at.floor} ${at.cell}`)) route.unshift(at);
				return [route];
			}
			for (const spot of next.get(key) ?? []) {
				const there = `${spot.floor} ${spot.cell}`;
				if (within.has(there) && !cameFrom.has(there)) cameFrom.set(there, {
					floor,
					cell
				});
			}
		}
		return [];
	};
	const ways = [...critical.ways.flatMap((way) => way.given ? [way.rooms, ...way.second?.given ? [way.second.rooms] : []] : []), ...critical.waysOut.map(({ rooms }) => rooms)];
	const cutOff = new Set(critical.ways.flatMap((way) => way.given ? [] : [way.asked.from, way.asked.to]));
	const gateHall = plan.rooms.find(({ kind }) => kind === "gateHall").id;
	const alone = critical.stops.flatMap((stop) => stop.given && cutOff.has(stop.asked.id) && stop.room !== gateHall ? [stop.room] : []);
	return [
		...plan.routes,
		...ways.filter((rooms) => rooms.length > 1).flatMap((rooms) => walk(rooms)),
		...alone.flatMap((room) => walk([room, gateHall], true))
	];
}
var cleared = /* @__PURE__ */ new WeakMap();
/** The cells of each place that is to be clear (`wants.isClear`), by its room: nothing stands on them, but what is flat or hangs. Two at one end are left out, for what is to be taken there has to stand on something. */
function squaresToClear(plan) {
	const before = cleared.get(plan);
	if (before) return before;
	const found = /* @__PURE__ */ new Map();
	const walked = new Set(walksOf(plan).flatMap((route) => route.map(({ floor, cell }) => `${floor} ${cell}`)));
	for (const place of plan.critical?.places ?? []) {
		if (!place.given || !place.asked.wants?.isClear) continue;
		for (const id of place.rooms) {
			const { floor, cells } = plan.rooms.find((room) => room.id === id);
			const [wide, long] = place.asked.least?.squares ?? [0, 0];
			if (cells.length < wide * long + 2) continue;
			const own = new Set(cells);
			const doors = new Set([...plan.openings, ...plan.walkways.flatMap((walkway) => walkway.doors)].flatMap((opening) => opening.floor === floor && opening.between.some((cell) => !own.has(cell)) ? opening.between : []));
			const at = (cell) => cell.split(":")[1].split(",").map(Number);
			const joins = (cell) => {
				const [u, v] = at(cell);
				return cells.filter((other) => {
					const [p, q] = at(other);
					return Math.abs(p - u) === 1 && Math.abs(q - v) === 1;
				}).length;
			};
			const apart = (one, other) => {
				const [[u, v], [p, q]] = [at(one), at(other)];
				return Math.hypot(u - p, v - q);
			};
			const far = (cell) => Math.min(1e400, ...[...doors].filter((door) => own.has(door)).map((door) => apart(cell, door)));
			const first = cells.filter((cell) => !doors.has(cell)).sort((a, b) => Number(joins(a) > 2) - Number(joins(b) > 2) || Number(walked.has(`${floor} ${a}`)) - Number(walked.has(`${floor} ${b}`)) || far(b) - far(a) || (a < b ? -1 : 1)).slice(0, 1);
			const next = cells.filter((cell) => !doors.has(cell) && first.some((one) => one !== cell && apart(one, cell) < 1.5)).sort((a, b) => Number(walked.has(`${floor} ${a}`)) - Number(walked.has(`${floor} ${b}`)) || joins(a) - joins(b) || far(b) - far(a) || (a < b ? -1 : 1)).slice(0, 1);
			const spare = [...first, ...next];
			found.set(id, cells.filter((cell) => !spare.includes(cell)));
		}
	}
	cleared.set(plan, found);
	return found;
}
// ../edsaperia/castle/src/castle/chance.ts
/** A number from 0 to 1 that depends only on the castle's seed and a name, so that one choice never moves another. */
function chanceOf(seed) {
	return (name) => {
		let hash = seed >>> 0;
		for (let i = 0; i < name.length; i++) hash = Math.imul(hash ^ name.charCodeAt(i), 16777619) >>> 0;
		return createRng(hash)();
	};
}
// ../edsaperia/castle/src/castle/entrances.ts
/** The castle's face at the gate stands this far out from the gate's edge. An entrance's own back wall covers it. */
var BACK_FACE = HALF_WALL + .05;
var outOfFrame = ({ at, along, out }, u, v) => [at[0] + along[0] * u + out[0] * v, at[1] + along[1] * u + out[1] * v];
var inFrame = ({ at, along, out }, x, y) => {
	const [dx, dy] = [x - at[0], y - at[1]];
	return [dx * along[0] + dy * along[1], dx * out[0] + dy * out[1]];
};
/** How many of the castle's storeys stand at its gate. */
function storeysAt({ floors, rooms }, cell) {
	let highest = 1;
	for (const { floor, solid } of floors) if (solid.includes(cell)) highest = Math.max(highest, floor);
	for (const { cells, floor, floorsHigh, openToSky } of rooms) if (!openToSky && cells.includes(cell)) highest = Math.max(highest, floor + floorsHigh - 1);
	return highest;
}
/** The share of castles that read as palaces, by how they are laid out. */
var PALACES = {
	usual: .28,
	symmetric: .55
};
/** Of the others, the shares with a barbican and a moat, and with a moat alone. The rest have only a gatehouse. */
var OUTWORKS = {
	barbican: .4,
	moat: .4
};
/** Which of the recipe's kinds a castle has. */
function choiceFor({ recipe: { entrance, siteKind, curtainWall, symmetry }, seed }) {
	if (entrance !== "any") return entrance;
	if (!(siteKind === "crag" || siteKind === "gorge" || curtainWall === "concentric") && chanceOf(seed)("entrance") < (symmetry === "none" ? PALACES.usual : PALACES.symmetric)) return "porch";
	const roll = chanceOf(seed)("outworks");
	return roll < OUTWORKS.barbican ? "barbican" : roll < OUTWORKS.barbican + OUTWORKS.moat ? "moat" : "gatehouse";
}
function gatehouseFor(storeys, isFront, hasRoofs) {
	const body = Math.min(5.2, Math.max(3.4, storeys * FLOOR$3 - 1.6)) - (isFront ? 0 : .3);
	const [radius, foot] = isFront ? [1.15, 1.3] : [.95, 1.08];
	return {
		passage: {
			halfWidth: .9,
			springing: 1.3,
			top: 2.6,
			length: isFront ? 3 : 2.4
		},
		arch: {
			half: .75,
			springing: 1.15,
			top: 2.35
		},
		body: {
			halfWidth: 1.2,
			top: body
		},
		drums: {
			aside: isFront ? 2.35 : 2.12,
			out: isFront ? 2.5 : 2,
			radius,
			foot,
			top: body + (isFront ? 1.7 : 1.1),
			hasRoofs
		}
	};
}
function porchFor(isFront) {
	const [apex, eaves] = isFront ? [5.3, 3.5] : [4.7, 3.3];
	return {
		halfWidth: 1.75,
		depth: 2.3,
		arch: {
			half: .95,
			springing: 1.5,
			top: 2.95
		},
		vault: {
			half: 1.4,
			springing: 1.6,
			top: 3.15
		},
		eaves,
		apex,
		landing: 3.3,
		steps: {
			count: isFront ? 10 : 8,
			riser: .16,
			tread: .3,
			halfWidth: isFront ? 3 : 2.4
		}
	};
}
function barbicanFor({ to }, seed) {
	const from = to - .2;
	return {
		side: chanceOf(seed)("barbican side") < .5 ? -1 : 1,
		halfWidth: 4,
		from,
		to: from + 5.2,
		wallTop: 1.75,
		gateOut: from + 2.6,
		turrets: {
			radius: .8,
			foot: .95,
			top: 2.9
		}
	};
}
var known$6 = /* @__PURE__ */ new WeakMap();
/** What stands before each gate, in the order of `plan.gates`. */
function entrancesOf(plan) {
	const before = known$6.get(plan);
	if (before) return before;
	const choice = choiceFor(plan);
	const kind = choice === "plain" || choice === "porch" ? choice : "gatehouse";
	const hasRoofs = chanceOf(plan.seed)("gatehouse roofs") < .55;
	const made = plan.gates.map(({ cell, edge: [p, q], inward }, i) => {
		const isFront = i === 0;
		const out = [-inward[0], -inward[1]];
		const { length } = gatehouseFor(1, isFront, false).passage;
		const bridge = choice === "moat" || choice === "barbican" ? {
			halfWidth: .78,
			from: length,
			lands: length + 2.9,
			to: length + MOAT_REACHES + .6
		} : void 0;
		return {
			kind,
			isFront,
			out,
			along: [out[1], -out[0]],
			at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
			back: Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.5 ? -.42 : 0,
			...kind === "gatehouse" && { gatehouse: gatehouseFor(storeysAt(plan, cell), isFront, hasRoofs && isFront) },
			...kind === "porch" && { porch: porchFor(isFront) },
			...bridge && { bridge },
			...bridge && choice === "barbican" && isFront && { barbican: barbicanFor(bridge, plan.seed) }
		};
	});
	known$6.set(plan, made);
	return made;
}
/** The buttress on each front corner of a porch: how far its middle is outside the corner, and how far its face stands out from the front. */
var PORCH_BUTTRESS = {
	aside: .08,
	out: .16
};
/** A porch's cheek walls, beside its steps. */
var CHEEK = .36;
/** The paving that leads to the foot of a porch's steps. */
var PATH = {
	halfWidth: 1.1,
	long: 5
};
/** The paving of a barbican's court: from the bridge, and across to the gate. */
var COURT_PAVING = .95;
/** Whether a place in a barbican's court has nothing on it but grass. */
function isBareCourt({ halfWidth, from, to, gateOut, side }, u, v, spare) {
	const wall = .3 + spare;
	if (Math.abs(u) > halfWidth - wall - .3 || v > to - wall - .3 || v < from + spare) return false;
	const paved = COURT_PAVING + spare;
	return !(Math.abs(u) < paved && v < gateOut + paved || u * side > -paved && Math.abs(v - gateOut) < paved);
}
/** Whether a place on the ground, or any within `spare` of it, is under some entrance's stone. */
function isUnderEntrance(plan, x, y, spare) {
	return entrancesOf(plan).some((entrance) => {
		if (entrance.kind === "plain") return false;
		const [along, v] = inFrame(entrance, x, y);
		const u = Math.abs(along);
		if (entrance.gatehouse) {
			const { passage, body, drums } = entrance.gatehouse;
			if (u < body.halfWidth + spare && v > entrance.back && v < passage.length + spare || Math.hypot(u - drums.aside, v - drums.out) < drums.foot + spare) return true;
			const { bridge, barbican } = entrance;
			if (bridge && u < bridge.halfWidth + .3 + spare && v > bridge.from && v < bridge.to + spare) return true;
			if (barbican && [barbican.from, barbican.to].some((at) => Math.hypot(u - barbican.halfWidth, v - at) < barbican.turrets.foot + .05 + spare)) return true;
			return barbican !== void 0 && u < barbican.halfWidth + 1 + spare && v > barbican.from - spare && v < barbican.to + 1 + spare && !isBareCourt(barbican, along, v, spare);
		}
		const { landing, steps } = entrance.porch;
		const foot = landing + steps.count * steps.tread;
		return u < steps.halfWidth + .36 + spare && v > entrance.back && v < foot + spare || u < PATH.halfWidth + spare && v > 0 && v < foot + PATH.long + spare;
	});
}
var clampShare = (value) => Math.min(1, Math.max(0, value));
/** The land starts to fall this far before the steps do, so that it is always under them. */
var FALLS_SOONER = 1.2;
/** The low ground before a porch is this wide and deep, and runs out over as much again. */
var LOW$3 = {
	halfWidth: 6,
	deep: 7,
	over: 7
};
/** How far the ground is below the castle's own level at a place in plan, for the steps before its porches. */
function groundFall(plan, x, y) {
	let most = 0;
	for (const entrance of entrancesOf(plan)) {
		if (!entrance.porch) continue;
		const { landing, steps: { count, riser, tread } } = entrance.porch;
		const [u, v] = inFrame(entrance, x, y);
		const run = count * tread;
		const down = clampShare((v - landing + FALLS_SOONER) / run);
		const kept = Math.min(clampShare((LOW$3.halfWidth + LOW$3.over - Math.abs(u)) / LOW$3.over), clampShare((landing + run + LOW$3.deep + LOW$3.over - v) / LOW$3.over));
		most = Math.max(most, count * riser * down * kept);
	}
	return most;
}
/**
* It starts this far from the castle. Each bank is so wide. They are straight slopes, and those of a wet one are wider
* than the land's squares are across, or the water's edge would be a saw. A dry one is cut steep, for its rock to show, but
* not too steep to climb out of.
*/
var BANKS = {
	near: .3,
	wet: 2.05,
	dry: 1.6
};
/** From a cell's middle to about where its walls stand. */
var CELL_REACH = 1.1;
/** How far from the castle's stone it reaches. */
var MOAT_REACHES = 6.4;
/** How deep its bed is under the castle's ground, and how high its water stands. No deeper than one can wade: 0.9 m. */
var MOAT_BED = {
	wet: 1,
	dry: 2.1
};
function moatOf(plan) {
	if (!entrancesOf(plan).some(({ bridge }) => bridge)) return null;
	const { siteKind } = plan.recipe;
	const isOnRock = siteKind === "crag" || siteKind === "coast" || siteKind === "gorge";
	return {
		isWet: !isOnRock,
		isRound: !isOnRock || plan.gates.length > 1
	};
}
/** How far below the castle's ground the moat is cut, this far from the castle's stone, at a place in plan. */
function moatDepth(plan, { isWet, isRound }, away, x, y) {
	const { near } = BANKS;
	const bank = isWet ? BANKS.wet : BANKS.dry;
	return Math.min(clampShare((away - near) / bank), clampShare((MOAT_REACHES - away) / bank)) * (isRound ? 1 : clampShare((inFrame(entrancesOf(plan)[0], x, y)[1] + 5) / 4)) * (isWet ? MOAT_BED.wet : MOAT_BED.dry);
}
/** Round stone that the moat keeps its distance from, besides the castle's cells: each gatehouse's towers and front, as [place, radius]. */
function outerStone(plan) {
	return entrancesOf(plan).flatMap((entrance) => {
		if (!entrance.gatehouse) return [];
		const { drums: { aside, out, foot }, passage: { length } } = entrance.gatehouse;
		return [
			[outOfFrame(entrance, -aside, out), foot],
			[outOfFrame(entrance, aside, out), foot],
			[outOfFrame(entrance, 0, length - 1), 1]
		];
	});
}
/**
* How high a stretch of the castle's wall is covered by the entrance built against it, given two places in plan: 0 where
* nothing is. `near` reaches further, to all that stands before the wall and would hide what hangs on it.
*/
function wallCoveredTo(plan, from, to, near = false) {
	for (const entrance of entrancesOf(plan)) {
		if (entrance.kind === "plain") continue;
		const [[u0, v0], [u1, v1]] = [inFrame(entrance, ...from), inFrame(entrance, ...to)];
		if (Math.max(Math.abs(v0), Math.abs(v1)) > .8) continue;
		const { gatehouse, porch } = entrance;
		const [half, top] = gatehouse ? near ? [gatehouse.drums.aside + gatehouse.drums.foot, gatehouse.drums.top] : [gatehouse.body.halfWidth, gatehouse.body.top] : [porch.halfWidth + (near ? .4 : 0), porch.apex];
		const isOver = Math.min(u0, u1) < .1 && Math.max(u0, u1) > -.1;
		if (Math.min(u0, u1) < half - .05 && Math.max(u0, u1) > .05 - half) return porch && !isOver && !near ? porch.eaves : top;
	}
	return 0;
}
/** Whether some entrance fills a storey of the air at a place, for what light gets by it. */
function fillsStorey(plan, x, y, floor) {
	const middle = (floor - .5) * FLOOR$3;
	return entrancesOf(plan).some(({ gatehouse, porch, back, ...frame }) => {
		if (!gatehouse && !porch) return false;
		const [along, v] = inFrame(frame, x, y);
		const u = Math.abs(along);
		if (gatehouse) {
			const { passage, body, drums } = gatehouse;
			if (Math.hypot(u - drums.aside, v - drums.out) < drums.radius) return middle < drums.top;
			return v > back && v < passage.length && u < body.halfWidth && middle < body.top && (u > passage.halfWidth || floor > 1);
		}
		return u < porch.halfWidth && v > back && v < porch.depth && floor === 2;
	});
}
// ../edsaperia/castle/src/materials/noise.ts
/** A number in [0, 1) that depends only on the whole numbers given. */
function hash01(a, b) {
	let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
	h = Math.imul(h ^ h >>> 15, 739982445);
	h = Math.imul(h ^ h >>> 12, 695872825);
	return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
// ../edsaperia/castle/src/props/millWorks.ts
/** Heights over the floor, and how deep in the room each is from the wall. `gain` is how much faster the upright shaft goes than the wheel. */
var MILL = {
	axle: .55,
	pit: {
		deep: .4,
		radius: .48,
		pegs: 24,
		gain: 24 / 9
	},
	stones: {
		deep: .72,
		high: 1.16,
		radius: .4,
		thick: .1
	},
	hoist: {
		deep: 1.62,
		high: 1.56
	},
	/** The wheel that the sluice's chain is wound on: how far beside the middle of the stones, and out of the wall. */
	hand: {
		aside: 1,
		deep: .45,
		high: .5,
		radius: .27
	}
};
var { pit, stones, hoist } = MILL;
(pit.radius - .05) / pit.gain;
/** How far the frame under the stones goes to each side, and in and out. */
var FRAME = {
	aside: .56,
	deep: .5
};
// ../edsaperia/castle/src/terrain/channel.ts
/** How far the ground stands above the water. */
var BANK = {
	river: 1,
	gorge: 8
};
/** How far below the land's own water level the water runs, and its bed: as `cutRivers` makes them for a large river. */
var LARGE_RIVER = {
	below: 1.8,
	water: 1.05
};
// ../edsaperia/castle/src/castle/greatVaults.ts
/** Half the breadth of the stone between two arches, which stands on the pier between them. */
var HALF_BAND = .3;
var STOPS = [
	0,
	.3,
	.55,
	.75,
	.9,
	1
];
/** Vaults go on this far past the lines of their piers, for cells that reach out over them. */
var PAST$1 = .6;
var placeIn = ({ origin, a, b }, s, t) => [origin[0] + a[0] * s + b[0] * t, origin[1] + a[1] * s + b[1] * t];
/** The plane through a height at one place that rises by `slope` along a direction. */
function planeOf([x, y], height, [dx, dy], slope) {
	return [
		dx * slope,
		dy * slope,
		height - (x * dx + y * dy) * slope
	];
}
var area = (outline) => outline.reduce((sum, [x, y], i) => {
	const [u, v] = outline[(i + 1) % outline.length];
	return sum + x * v - u * y;
}, 0) / 2;
/**
* One bay of vault: arches on all four of its sides, meeting in creases from corner to corner. `linesA` and `linesB` are
* the lines its piers stand on. `isEnd` says on which of its sides (low a, high a, low b, high b) nothing follows. `widest`
* is half the widest arch of all the bays beside each other, which must curve alike to meet.
*/
function vaultFacets(rows, [a0, a1], [b0, b1], isEnd, springing, top, widest = Math.max(a1 - a0, b1 - b0) / 2 - HALF_BAND) {
	const [ma, mb] = [(a0 + a1) / 2, (b0 + b1) / 2];
	const [ha, hb] = [(a1 - a0) / 2, (b1 - b0) / 2];
	const [ra, rb] = [ha - HALF_BAND, hb - HALF_BAND];
	const rise = top - springing;
	const steep = Math.max(1, rise / widest);
	const heightAt = (t) => springing + archHeight(1 - t, 1, steep) / archHeight(1, 1, steep) * rise;
	const facets = [];
	const add = (outline, plane) => {
		if (Math.abs(area(outline)) < 1e-9) return;
		facets.push({
			outline: area(outline) > 0 ? outline : outline.reverse(),
			plane
		});
	};
	for (const [sa, endA] of [[-1, isEnd[0]], [1, isEnd[1]]]) for (const [sb, endB] of [[-1, isEnd[2]], [1, isEnd[3]]]) {
		const [ea, eb] = [ha + (endA ? PAST$1 : 0), hb + (endB ? PAST$1 : 0)];
		const at = (s, t) => placeIn(rows, ma + sa * s, mb + sb * t);
		STOPS.slice(1).forEach((far, i) => {
			const near = STOPS[i];
			const [low, high] = [heightAt(far), heightAt(near)];
			const wayA = [rows.a[0] * sa, rows.a[1] * sa];
			const wayB = [rows.b[0] * sb, rows.b[1] * sb];
			add([
				at(near * ra, near * rb),
				at(far * ra, far * rb),
				at(far * ra, eb),
				at(near * ra, eb)
			], planeOf(at(near * ra, 0), high, wayA, (low - high) / ((far - near) * ra)));
			add([
				at(near * ra, near * rb),
				at(far * ra, far * rb),
				at(ea, far * rb),
				at(ea, near * rb)
			], planeOf(at(0, near * rb), high, wayB, (low - high) / ((far - near) * rb)));
		});
		add([
			at(ra, rb),
			at(ea, rb),
			at(ea, eb),
			at(ra, eb)
		], [
			0,
			0,
			springing
		]);
	}
	return facets;
}
/** Stone that spreads from the foot of a square stem to `reach` beyond it, like a mushroom's. */
function corbelFacets(rows, [a0, a1], [b0, b1], reach, foot, top) {
	const facets = [];
	const outs = [...STOPS.map((t) => 1 - t).reverse(), 1.6];
	const heightAt = (k) => foot + archHeight(Math.min(1, k), 1, 1) * (top - foot);
	outs.slice(1).forEach((far, i) => {
		const near = outs[i];
		const ring = (k) => {
			const d = k * reach;
			return [
				placeIn(rows, a0 - d, b0 - d),
				placeIn(rows, a1 + d, b0 - d),
				placeIn(rows, a1 + d, b1 + d),
				placeIn(rows, a0 - d, b1 + d)
			];
		};
		const [inner, outer] = [ring(near), ring(far)];
		const ways = [
			[-rows.b[0], -rows.b[1]],
			[rows.a[0], rows.a[1]],
			[rows.b[0], rows.b[1]],
			[-rows.a[0], -rows.a[1]]
		];
		inner.forEach((p, side) => {
			const next = (side + 1) % 4;
			const outline = [
				p,
				outer[side],
				outer[next],
				inner[next]
			];
			facets.push({
				outline: area(outline) > 0 ? outline : outline.reverse(),
				plane: planeOf(p, heightAt(near), ways[side], (heightAt(far) - heightAt(near)) / ((far - near) * reach))
			});
		});
	});
	return facets;
}
/** The part of a convex outline that is inside another, both anticlockwise. */
function clip(outline, by) {
	let left = outline.slice();
	by.forEach((p, i) => {
		if (left.length === 0) return;
		const q = by[(i + 1) % by.length];
		const inside = ([x, y]) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
		left = left.flatMap((one, k) => {
			const other = left[(k + 1) % left.length];
			const [s, t] = [inside(one), inside(other)];
			const cut = s * t < 0 && Math.min(Math.abs(s), Math.abs(t)) > 1e-9 ? [[one[0] + (other[0] - one[0]) * s / (s - t), one[1] + (other[1] - one[1]) * s / (s - t)]] : [];
			return s >= -1e-9 ? [one, ...cut] : cut;
		});
	});
	return left.length < 3 || area(left) < 1e-7 ? [] : left;
}
var heightOn = ({ plane: [a, b, c] }, [x, y]) => a * x + b * y + c;
/** The underside of one cell, which can all be seen from its centre. */
function undersideOf(maker, facets, centre, outline) {
	const pieces = outline.every((q, i) => {
		const [p, r] = [outline[(i + outline.length - 1) % outline.length], outline[(i + 1) % outline.length]];
		return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) >= -1e-9;
	}) ? [outline] : outline.map((p, i) => [
		centre,
		p,
		outline[(i + 1) % outline.length]
	]);
	for (const facet of facets) for (const piece of pieces) {
		const own = clip(facet.outline, piece);
		if (own.length) maker.face("Carved stone", own.map((p) => [...p, heightOn(facet, p)]).reverse());
	}
}
/**
* The outer face over an underside, along one side of a cell that runs with the cell on its left: from the underside up
* to `top`, standing `out` from the side, no lower than `low`. It goes on by `further` past its two ends, or
* ends short of them if that is below 0, to meet the next face round a corner.
*/
function faceOver(maker, facets, from, to, low, top, out = HALF_WALL, further = [0, 0]) {
	const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const d = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
	const at = (along, z, aside) => {
		const s = aside === 0 ? along : along < 1e-6 ? -further[0] : along > length - 1e-6 ? length + further[1] : Math.min(length + further[1], Math.max(-further[0], along));
		return [
			from[0] + d[0] * s + d[1] * aside,
			from[1] + d[1] * s - d[0] * aside,
			z
		];
	};
	for (const facet of facets) {
		let [start, end] = [0, length];
		facet.outline.forEach((p, i) => {
			const q = facet.outline[(i + 1) % facet.outline.length];
			const inside = (s) => {
				const [x, y] = [from[0] + d[0] * s - d[1] * 1e-4, from[1] + d[1] * s + d[0] * 1e-4];
				return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
			};
			const [s, t] = [inside(0), inside(length)];
			if (s < 0 && t < 0) end = -1;
			else if (s < 0) start = Math.max(start, length * s / (s - t));
			else if (t < 0) end = Math.min(end, length * s / (s - t));
		});
		if (end - start < 1e-6) continue;
		const height = (s) => heightOn(facet, [from[0] + d[0] * s, from[1] + d[1] * s]);
		const [zs, ze] = [height(start), height(end)];
		const stops = (zs - low) * (ze - low) < 0 ? [
			start,
			start + (end - start) * (low - zs) / (ze - zs),
			end
		] : [start, end];
		stops.slice(1).forEach((t, i) => {
			const s = stops[i];
			const [p, q] = [Math.max(low, height(s)), Math.max(low, height(t))];
			if (Math.max(top - p, top - q) < 1e-6) return;
			maker.face("Ashlar wall", [
				at(s, p, out),
				at(t, q, out),
				at(t, top, out),
				at(s, top, out)
			]);
			if (out > 0 && height((s + t) / 2) >= low) maker.face("Carved stone", [
				at(s, p, 0),
				at(t, q, 0),
				at(t, q, out),
				at(s, p, out)
			]);
		});
	}
}
/** How high an underside is over a place in plan, or Infinity where it does not reach. */
function heightOver(facets, [x, y]) {
	const over = facets.find(({ outline }) => outline.every((p, i) => {
		const q = outline[(i + 1) % outline.length];
		return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) >= -1e-9;
	}));
	return over ? heightOn(over, [x, y]) : 1e400;
}
// ../edsaperia/castle/src/castle/overChannel.ts
/** The cells of the plan's rows, turned by 45° from its axes: `a` in through the gate and `b` across. */
var ROWS = {
	origin: [0, 0],
	a: [Math.SQRT1_2, Math.SQRT1_2],
	b: [-Math.SQRT1_2, Math.SQRT1_2]
};
/** From one row to the next. */
var ROW = Math.SQRT2 * H;
/** How far below the castle's floors the water and the bed are. */
var depthsOf = (kind) => ({
	water: BANK[kind],
	bed: BANK[kind] + LARGE_RIVER.water
});
/** How far down what stands on the ground goes at a place: to the bed, in a channel. */
function footAt(storeys, at) {
	const { channel } = storeys.plan;
	return channel && storeys.isOverChannel(storeys.cellAt(at[0], at[1])) ? depthsOf(channel.kind).bed + 1 : storeys.isOverRoom(at) ? OVER_ROOM : FOOTING$1;
}
/** Everything on the lowest floor over the channel. A corridor's narrow bridge has piers like the rest here, though the plan names none. */
function spansOver(storeys) {
	const { channel } = storeys.plan;
	if (!channel) return [];
	const { lowest, bridges } = channel;
	const carried = new Set(bridges.flatMap(({ cells }) => cells));
	const left = new Set(channel.cells.filter((id) => !carried.has(id) && storeys.at(lowest, id) !== void 0));
	const narrow = [...left].flatMap((first) => {
		if (!left.delete(first)) return [];
		const group = [first];
		for (const id of group) for (const { beyond } of storeys.cells.get(id).sides) if (beyond && left.delete(beyond)) group.push(beyond);
		return [group];
	});
	return [...bridges.flatMap(({ cells }) => spansOf$1(storeys, cells, lowest)), ...narrow.flatMap((cells) => spansOf$1(storeys, cells, lowest))];
}
function spansOf$1(storeys, cells, lowest) {
	const rowOf = new Map(cells.map((id) => {
		const [x, y] = storeys.cells.get(id).centre;
		return [id, {
			a: Math.round((x + y) / (2 * H)),
			b: Math.round((y - x) / (2 * H))
		}];
	}));
	const bs = [...rowOf.values()].map(({ b }) => b);
	/** Which rows of a column are carried, as text. The plan's piers stand where this changes, and between. */
	const profile = (column) => Array.from({ length: 5 }, (_, i) => [...rowOf.values()].some(({ a, b }) => b === column && a === i - 2) ? "1" : "0").join("");
	const spans = [];
	const last = Math.max(...bs);
	for (let start = Math.min(...bs); start <= last;) {
		let end = start;
		const own = profile(start);
		while (end < last && profile(end + 1) === own) end++;
		for (const { 0: run, index } of own.matchAll(/1+/g)) {
			const lines = (from, length) => {
				const count = Math.ceil(length / 3);
				return Array.from({ length: count + 1 }, (_, i) => (from + length * i / count) * ROW);
			};
			const [linesA, linesB] = [lines(index - 2 - .5, run.length), lines(start - .5, end - start + 1)];
			const widest = Math.max(linesA[1] - linesA[0], linesB[1] - linesB[0]) / 2 - HALF_BAND;
			const top = (lowest - 1) * FLOOR$3 - .24;
			const springing = top - widest * 1.1;
			const bank = 2.5 * ROW - 1e-6;
			spans.push({
				springing,
				cells: cells.filter((id) => {
					const { a, b } = rowOf.get(id);
					return b >= start && b <= end && a + 2 >= index && a + 2 < index + run.length;
				}),
				facets: linesA.slice(1).flatMap((a, i) => linesB.slice(1).flatMap((b, j) => vaultFacets(ROWS, [linesA[i], a], [linesB[j], b], [
					i === 0,
					i === linesA.length - 2,
					j === 0,
					j === linesB.length - 2
				], springing, top))),
				piers: linesA.filter((a) => Math.abs(a) < bank).flatMap((a) => linesB.map((b) => [ROWS.a[0] * a + ROWS.b[0] * b, ROWS.a[1] * a + ROWS.b[1] * b]))
			});
		}
		start = end + 1;
	}
	return spans;
}
// ../edsaperia/castle/src/castle/machines/walls.ts
/** A place before a wall in the drawing's coordinates: so far along it, out from its face, and up from the plan's ground. */
var before$1 = ({ middle: [x, y], inwards: [ix, iy] }, along, out, up) => ({
	x: x + iy * along + ix * out,
	y: up,
	z: -(y - ix * along + iy * out)
});
/** The turn of a part that faces so. */
var facing$1 = ([x, y]) => Exact.atan2(y, x);
// ../edsaperia/castle/src/castle/machines/millPlace.ts
/** How far out from the wall the wheel's middle is, over the river. */
var WHEEL_OUT = 1.2 + 2 * HALF_WALL;
/** A sluice's width, how far upstream of the wheel's middle it is, and how far before the wall. */
var SLUICE = {
	wide: .95,
	along: 2.35,
	out: -WHEEL_OUT
};
/** The stones need so much floor straight in from the wall, and to each side; and the hoist before them so much. */
var WORKS = {
	deep: 1.3,
	hoist: 2,
	aside: .62
};
/** Beside the stones, for the hand wheel and whoever hauls on its chain: floor so far along the wall, and so deep. */
var HAND = {
	from: .7,
	to: 2.2,
	deep: .75
};
/** Walls whose middle is so near the stones. */
var BY_STONES = {
	deep: MILL.stones.deep,
	near: 1.2
};
var known$5 = /* @__PURE__ */ new WeakMap();
var hasMill = ({ plan: { recipe: { machine } } }) => machine === "mill" || machine === "all";
/** One with a hoist if there is any, and as near the front gate as can be. */
function millWallOf(storeys) {
	const { plan } = storeys;
	if (!known$5.has(plan)) known$5.set(plan, find$1(storeys));
	return known$5.get(plan);
}
function find$1(storeys) {
	const { plan } = storeys;
	if (plan.channel?.kind !== "river") return void 0;
	const walked = new Set(walksOf(plan).flatMap((walk) => walk.map(({ floor, cell }) => `${floor} ${cell}`)));
	const place = ({ middle: [x, y], inwards: [ix, iy] }, along, inwards) => storeys.cellAt(x + iy * along + ix * inwards, y - ix * along + iy * inwards);
	/** Whether there is nothing but river before a wall, so far to each side of its middle, on a floor. */
	const isOpen = (wall, floor, reach) => {
		for (let along = -reach; along <= reach + 1e-9; along += .25) for (const out of [
			.3,
			1,
			1.6,
			2
		]) {
			const cell = place(wall, along, -out - 2 * HALF_WALL);
			if (!storeys.isOverChannel(cell) || storeys.at(floor, cell) !== void 0) return false;
		}
		return true;
	};
	const hasFloor = (wall, aside, ...far) => [
		-aside,
		0,
		aside
	].every((along) => far.every((deep) => {
		const there = storeys.at(1, place(wall, along, deep));
		return isRoom(there) && there.id === wall.room.id;
	}));
	const hasHandFloor = (wall, side) => [
		.12,
		.4,
		HAND.deep
	].every((deep) => Array.from({ length: 7 }, (_, i) => HAND.from + i / 6 * (HAND.to - HAND.from)).every((along) => {
		const there = storeys.at(1, place(wall, side * along, deep));
		return isRoom(there) && there.id === wall.room.id;
	}));
	const [p, q] = plan.gate.edge;
	const gate = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
	const far = ({ middle }) => Math.hypot(middle[0] - gate[0], middle[1] - gate[1]);
	return plan.rooms.filter((room) => room.floor === 1 && (room.purpose === "mill" || room.kind === "chamber" && !room.openToSky && !room.purpose && !room.cells.some((cell) => walked.has(`1 ${cell}`)))).flatMap((room) => room.cells.flatMap((cell) => storeys.cells.get(cell).sides.flatMap((side) => {
		const stand = storeys.standing(1, cell, side);
		if (stand.kind !== "wall" || stand.opening || side.length < 1.5 || !storeys.isOverChannel(side.beyond)) return [];
		const inwards = leftOf$1(direction(side.from, side.to));
		return [{
			room,
			cell,
			beyond: side.beyond,
			inwards,
			length: side.length,
			middle: [(side.from[0] + side.to[0]) / 2 + inwards[0] * HALF_WALL, (side.from[1] + side.to[1]) / 2 + inwards[1] * HALF_WALL]
		}];
	}))).filter((wall) => isOpen(wall, 1, 2.4) && isOpen(wall, 2, 1.5) && hasFloor(wall, WORKS.aside, .3, 1, WORKS.deep)).map((wall) => ({
		...wall,
		hasHoist: hasFloor(wall, .3, WORKS.hoist),
		handSides: [1, -1].filter((side) => hasHandFloor(wall, side))
	})).sort((a, b) => Number(b.room.purpose === "mill") - Number(a.room.purpose === "mill") || Number(b.hasHoist) - Number(a.hasHoist) || far(a) - far(b))[0];
}
/** Which side of the wheel's middle the sluice is on, upstream or down, whichever has no pier in it: 1 or -1 along the wall. */
function sluiceSide(storeys, wall) {
	const { channel } = storeys.plan;
	const piers = [...spansOver(storeys).flatMap((span) => span.piers), ...(channel?.bridges ?? []).flatMap((bridge) => bridge.piers)];
	return [1, -1].find((way) => {
		const { x, z } = before$1(wall, way * SLUICE.along, SLUICE.out, 0);
		return piers.every(([a, b]) => Math.hypot(a - x, b + z) > 1);
	});
}
/** On which side of the stones the hand wheel is: the sluice's own if there is floor there. None without a sluice to work. */
function handSide(storeys, wall) {
	const sluice = sluiceSide(storeys, wall);
	return sluice && (wall.handSides.includes(sluice) ? sluice : wall.handSides[0]);
}
var isMillRoom = (storeys, room) => hasMill(storeys) && millWallOf(storeys)?.room.id === room;
/** The cells that the works stand on, for nothing else to. */
function millStandsOn(storeys) {
	const wall = hasMill(storeys) ? millWallOf(storeys) : void 0;
	if (!wall) return [];
	const { middle: [x, y], inwards: [ix, iy] } = wall;
	const side = handSide(storeys, wall) ?? 0;
	const beside = side ? [
		HAND.from,
		(HAND.from + HAND.to) / 2,
		HAND.to
	].map((along) => [.45, along * side]) : [];
	return [[...new Set([
		[.5, 0],
		[WORKS.deep, 0],
		...wall.hasHoist ? [[WORKS.hoist, 0]] : [],
		...beside
	].map(([deep, along]) => storeys.cellAt(x + ix * deep + iy * along, y + iy * deep - ix * along)))].map((cell) => ({
		floor: 1,
		cell
	}))];
}
/** The middle of the works on the floor, and how far they go to each side of the line in from the wall and along it. */
function millWorksIn(storeys, room) {
	const wall = hasMill(storeys) ? millWallOf(storeys) : void 0;
	if (wall?.room.id !== room) return void 0;
	const { middle: [x, y], inwards, hasHoist } = wall;
	const deep = hasHoist ? WORKS.hoist : WORKS.deep;
	return {
		at: [x + inwards[0] * deep / 2, y + inwards[1] * deep / 2],
		inwards,
		aside: WORKS.aside,
		along: deep / 2
	};
}
/** The floor beside the stones that the hand wheel stands on, and whoever hauls on it, if it has one: as `millWorksIn` has the works. */
function handWorksIn(storeys, room) {
	const wall = hasMill(storeys) ? millWallOf(storeys) : void 0;
	const side = wall?.room.id === room ? handSide(storeys, wall) : void 0;
	if (!wall || !side) return void 0;
	const { middle: [x, y], inwards: [ix, iy] } = wall;
	const [deep, along] = [HAND.deep / 2, side * (HAND.from + HAND.to) / 2];
	return {
		at: [x + ix * deep + iy * along, y + iy * deep - ix * along],
		inwards: wall.inwards,
		aside: (HAND.to - HAND.from) / 2,
		along: deep
	};
}
/** Whether a wall is behind or beside the stones: nothing hangs there, or stands against it. */
function isByMill(storeys, floor, cell, side) {
	const wall = hasMill(storeys) && floor === 1 ? millWallOf(storeys) : void 0;
	if (!wall?.room.cells.includes(cell)) return false;
	const { from, to } = storeys.cells.get(cell).sides[side];
	const { middle: [x, y], inwards: [ix, iy] } = wall;
	return Math.hypot((from[0] + to[0]) / 2 - x - ix * BY_STONES.deep, (from[1] + to[1]) / 2 - y - iy * BY_STONES.deep) < BY_STONES.near;
}
/** Where a lantern hangs on a post of the stones' frame, over its bracket's foot, and the way it faces: into the room. */
function millLantern(storeys, room) {
	const wall = hasMill(storeys) ? millWallOf(storeys) : void 0;
	if (wall?.room.id !== room) return void 0;
	const { middle: [x, y], inwards: [ix, iy] } = wall;
	const [deep, aside] = [MILL.stones.deep + FRAME.deep + .055, -FRAME.aside];
	return {
		at: [
			x + ix * deep + iy * aside,
			y + iy * deep - ix * aside,
			.62
		],
		facing: Exact.atan2(iy, ix)
	};
}
// ../edsaperia/castle/src/castle/machines/wheelPlace.ts
/** The cell beside the line in from the gate, and one behind those along the wall: so far from both, in grid units. */
var CELL = {
	aside: 1.707,
	in: [2, 3.2]
};
var known$4 = /* @__PURE__ */ new WeakMap();
function wheelSpotOf(storeys) {
	const { plan } = storeys;
	if (known$4.has(plan)) return known$4.get(plan);
	const entrance = entrancesOf(plan)[0];
	const hall = plan.rooms.find(({ kind }) => kind === "gateHall");
	let found;
	if (hall && hall.floorsHigh > 1 && entrance.kind === "gatehouse") {
		const walked = new Set(walksOf(plan).flatMap((route) => route.map(({ floor, cell }) => `${floor} ${cell}`)));
		const beside = hall.cells.flatMap((cell) => {
			const [along, out] = inFrame(entrance, ...storeys.cells.get(cell).centre);
			if (Math.abs(Math.abs(along) - CELL.aside) > .1 || -out < CELL.in[0] || -out > CELL.in[1]) return [];
			return [{
				room: hall.id,
				floor: hall.floor,
				cell,
				along,
				out,
				side: along > 0 ? 1 : -1
			}];
		});
		beside.sort((a, b) => b.side - a.side);
		found = beside.find(({ cell }) => !walked.has(`${hall.floor} ${cell}`)) ?? beside.find((spot) => walkRound(plan, spot));
	}
	known$4.set(plan, found);
	return found;
}
var hasWheel = ({ plan: { recipe: { machine } } }) => machine === "treadwheel" || machine === "all";
/** Whether the castle has the wheel, and so a front gate whose bridge and grilles move, and are not built with the stone and the doors. */
var isGateWound = (storeys) => hasWheel(storeys) && wheelSpotOf(storeys) !== void 0;
/** Whether the wheel or its chains are in a cell, up to the vault: nothing is to hang there. */
function isUnderChains(storeys, room, cell) {
	const spot = hasWheel(storeys) ? wheelSpotOf(storeys) : void 0;
	if (!spot || spot.room !== room) return false;
	const [along, out] = inFrame(entrancesOf(storeys.plan)[0], ...storeys.cells.get(cell).centre);
	return out > spot.out - .3 && along * spot.side > -.3 && along * spot.side < CELL.aside + .3;
}
/** What the castle's machines stand on, which nothing else is to: told to the dressing before anything is furnished. */
var machinesStandOn = (storeys) => {
	const spot = hasWheel(storeys) ? wheelSpotOf(storeys) : void 0;
	return [...spot ? [[{
		floor: spot.floor,
		cell: spot.cell
	}]] : [], ...millStandsOn(storeys)];
};
// ../edsaperia/castle/src/floorplan/walledUp.ts
/** Whether somebody walks a way as it was answered: not to the first scene of a later round, which goes on from where the last round ended. */
var isWalkedSo = ({ stops }) => {
	const played = stops.flatMap(({ given, asked }) => given && !asked.wayIn && asked.round !== void 0 ? [asked] : []);
	const first = Math.min(...played.map(({ round }) => round));
	const gathered = new Set(played.filter(({ round }, i) => round !== first && played.findIndex((one) => one.round === round) === i).map(({ id }) => id));
	return ({ asked: { to } }) => !gathered.has(to);
};
var takenIn = (ways) => ways.flatMap((way) => way.given ? way.stretches ?? [] : []).map(({ passage }) => passage);
/** The wall between the two cells of a weak wall, as the doorway in it. */
function openingIn(plan, { from, to }) {
	const side = planCellsOf(plan.floors[0].cuts).get(from.cell).sides.find(({ beyond }) => beyond === to.cell);
	return {
		floor: from.floor,
		kind: "doorway",
		between: [from.cell, to.cell],
		edge: [side.from, side.to]
	};
}
/**
* The plan with the first weak wall that its answer goes by broken into a doorway, and with no other. `answer` answers the
* heist's ways again, for some passages: those that would have gone by another weak wall go round by this one, or walk.
*/
function withWalledUp(plan, answer) {
	const passages = plan.passages ?? [];
	const isWeak = ({ kind }) => kind === "forced";
	if (!passages.some(isWeak) || !plan.critical) return plan;
	const others = passages.filter((one) => !isWeak(one));
	const taken = new Set(takenIn(plan.critical.ways));
	const crawled = new Set(others.flatMap(({ id, from: { floor }, walls = [] }) => taken.has(id) ? walls.map((wall) => `${floor} ${wall}`) : []));
	const weak = takenIn(plan.critical.ways.filter(isWalkedSo(plan.critical))).flatMap((id) => passages.filter((one) => one.id === id && isWeak(one))).map((passage) => ({
		passage,
		opening: openingIn(plan, passage)
	})).find(({ opening: { floor, edge } }) => !crawled.has(`${floor} ${wallKey$1(...edge)}`));
	if (!weak) return {
		...plan,
		passages: others,
		critical: answer(others)
	};
	const { id } = weak.passage;
	const critical = answer([...others, weak.passage]);
	return {
		...plan,
		passages: others,
		openings: [...plan.openings, weak.opening],
		walledUp: weak.opening,
		critical: {
			...critical,
			ways: critical.ways.map((way) => {
				if (!way.given || !way.stretches) return way;
				const { stretches, ...rest } = way;
				const left = stretches.filter(({ passage }) => passage !== id);
				return left.length ? {
					...rest,
					stretches: left
				} : rest;
			})
		}
	};
}
// ../edsaperia/castle/src/castle/ceilings.ts
var RIB = {
	half: .045,
	deep: .075
};
/** A rib along an open edge: how far into each cell it goes, and how deep it is. */
var ALONG$1 = {
	into: .072,
	deep: .12
};
/** The block under the foot of a rib beside an octagon: half as wide as this, and out to here, as `besideOctagon` has places. */
var FOOT$2 = {
	half: .06,
	to: .4
};
/** What is there to be seen from behind lies this far over the web itself. */
var BACK = .004;
/** Whether p, q and r lie on one line. */
var inLine = (p, q, r) => Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) < 1e-6;
/** What is open round a cell, by the edges of its outline. `isSame` tells whether what is beyond a side is the same room. */
function openEdges(outline, sides, isSame) {
	const all = outline.map((at, i) => {
		const to = outline[(i + 1) % outline.length];
		const first = sides.findIndex(({ from }) => distance(from, at) < 1e-6);
		const next = sides[(first + 1) % sides.length];
		const own = isSame(sides[first].beyond);
		return distance(next.from, to) < 1e-6 ? own : [own, isSame(next.beyond)];
	});
	return (edge) => all[edge];
}
var NO_REACH = () => 0;
/**
* The corners of a cell's vault. Beside an octagon a cell has a side pushed in, whose ends lie on the way from its outer
* corners to its middle: there the rib is the outer corner's own, taken up part of the way along. Over a column, the rib
* lies level at the springing out to the rim of its abacus, `reachAt` the corner, and only rises from there, to the
* same crown, so that the ribs start on the rim and not all in one point in the middle (#303).
*/
function vaultCorners(outline, centre, floorsHigh, reachAt = NO_REACH) {
	const { springing, crown } = vaultHeights(floorsHigh);
	const ribFrom = (start) => (k) => k <= start ? springing : springing + archHeight((k - start) / (1 - start), 1, 1) * (crown - springing);
	return outline.map((at, i) => {
		const outer = [outline[(i + outline.length - 1) % outline.length], outline[(i + 1) % outline.length]].find((other) => inLine(other, at, centre) && distance(other, centre) > distance(at, centre));
		if (!outer) {
			const rim = Math.min(.5, reachAt(at) / distance(at, centre));
			return {
				at,
				foot: springing,
				rib: ribFrom(rim),
				rim
			};
		}
		const rib = ribFrom(Math.min(.5, reachAt(outer) / distance(outer, centre)));
		const start = 1 - distance(at, centre) / distance(outer, centre);
		return {
			at,
			foot: rib(start),
			rib: (k) => rib(start + (1 - start) * k),
			rim: 0
		};
	});
}
/**
* The feet of the ribs of a cell's vault over one of its corners (heads.ts): the rib from it to the middle, the arch
* over each open edge from it, and the block under the rib beside an octagon, each with its underside and its top
* where it starts. A place that is not a corner of the outline, as in the middle of an octagon's side, has none.
*/
function ribFeetAt(outline, centre, floorsHigh, isOpen, at) {
	const i = outline.findIndex((p) => distance(p, at) < 1e-6);
	if (i < 0) return [];
	const { springing } = vaultHeights(floorsHigh);
	const corner = vaultCorners(outline, centre, floorsHigh)[i];
	const feet = [{
		under: corner.foot - RIB.deep,
		top: corner.foot,
		passes: corner.foot > springing + 1e-6
	}];
	const n = outline.length;
	for (const [edge, half] of [[i, 0], [(i + n - 1) % n, 1]]) {
		const open = isOpen(edge);
		if (!(typeof open === "boolean" ? open : open[half])) continue;
		const [p, q] = [outline[edge], outline[(edge + 1) % n]];
		feet.push({
			under: inLine(p, q, centre) ? springing : springing - ALONG$1.deep,
			top: springing
		});
	}
	return feet;
}
/** The arch over an open edge, as both its cells have it: its height `k` of the way from either end to the middle. */
function agreedArch(length, floorsHigh) {
	const { springing, edge } = vaultHeights(floorsHigh);
	const rise = Math.min(edge - springing, length * 1.2);
	const steepness = Math.max(1, rise / (length / 2));
	return (k) => springing + archHeight(k, 1, steepness) / steepness * rise;
}
/**
* Where the webs meet an edge, and the arch over it if it is open, as a height at a share `u` of the way along it from
* `a` to `b`: from each corner's foot to a top, level first over the column's abacus there, `from` and `to` in from
* each end, where its foot is the springing (#303). Both cells beside it have the same line.
*/
function edgeLine(length, floorsHigh, footA, footB, from = 0, to = 0) {
	const { springing, edge } = vaultHeights(floorsHigh);
	const foot = Math.max(footA, footB);
	const rise = Math.min(edge - foot, length * 1.2);
	const top = foot + rise;
	const [ra, rb] = [footA > springing + 1e-6 ? 0 : from, footB > springing + 1e-6 ? 0 : to];
	return (u) => {
		const s = u * length;
		const [own, rim, half] = s < length / 2 ? [
			footA,
			ra,
			length / 2
		] : [
			footB,
			rb,
			length / 2
		];
		const k = ((s < length / 2 ? s : length - s) - rim) / (half - rim);
		if (k <= 0) return own;
		const steep = Math.max(1, rise / half);
		return own + archHeight(Math.min(1, k), 1, steep) / steep * (top - own);
	};
}
/** The straight pieces that the arch along an octagon's side is drawn in, and those of a rib. */
var [ARCH_STOPS, RIB_STOPS] = [archStops(3), archStops(4)];
/** The shares of the way from the rim of a column's abacus to the middle where a rib that starts there is drawn through. */
var RIM_ROWS = archStops(3);
/** A curve as it is drawn, straight from each of some places to the next. */
function drawn(stops, curve) {
	return (k) => {
		const i = Math.max(1, stops.findIndex((stop) => stop >= k - 1e-9));
		const [p, q] = [stops[i - 1], stops[i]];
		return curve(p) + (curve(q) - curve(p)) * (k - p) / (q - p);
	};
}
/** Where one line comes over another between 0 and 1, if it is under it at 0 and over it at 1. */
function crossing(one, other) {
	let [low, high] = [0, 1];
	for (let i = 0; i < 30; i++) {
		const middle = (low + high) / 2;
		if (one(middle) < other(middle)) low = middle;
		else high = middle;
	}
	return low;
}
/** How far up its own rib a cell's side is pushed in beside an octagon: half the octagon's side, of the way to the middle. */
var PUSHED_IN = .5 / H;
/**
* What crosses over one half of an octagon's side that is open to another cell: the octagon's arch, and the rib of the other
* cell. From the octagon's corner the arch is the lower, and from the middle of the side the rib. A rib along the arch goes
* only as far as that. Places are from 0 at the octagon's corner to 1 in the middle of its side.
*/
function besideOctagon(floorsHigh) {
	const { springing, crown } = vaultHeights(floorsHigh);
	const arch = drawn(ARCH_STOPS, agreedArch(1, floorsHigh));
	const ribFrom = drawn(RIB_STOPS, (k) => springing + archHeight(k, 1, 1) * (crown - springing));
	const rib = (k) => ribFrom((1 - k) * PUSHED_IN);
	/** Every place where either line bends, and where they cross. */
	const bends = [
		0,
		1,
		...ARCH_STOPS,
		...RIB_STOPS.map((stop) => 1 - stop / PUSHED_IN),
		crossing(arch, rib)
	].filter((k) => k >= 0 && k <= 1).sort((a, b) => a - b).filter((k, i, all) => i === 0 || k - all[i - 1] > 1e-6);
	const end = crossing((k) => arch(k) - ALONG$1.deep, (k) => rib(k) - RIB.deep);
	return {
		arch,
		rib,
		bends,
		along: [...ARCH_STOPS.filter((k) => k < end - 1e-6), end].map((k) => ({
			k,
			z: arch(k)
		}))
	};
}
/**
* Stone between a cell's rib and the arch over half a side of the octagon beside it, which is open to it. The octagon's
* arch is at its lowest where the cell's side is pushed in, and at its highest at the cell's outer corner.
*/
function fillBesideOctagon(maker, a, b, centre, base, floorsHigh) {
	const [outer, inner] = distance(a.at, centre) > distance(b.at, centre) ? [a, b] : [b, a];
	const { arch, rib, bends, along: half } = besideOctagon(floorsHigh);
	const n = leftOf$1(direction(a.at, b.at));
	const at = (k, z, into = 0) => {
		const [x, y] = along(inner.at, outer.at, k);
		return [
			x + n[0] * into,
			y + n[1] * into,
			base + z
		];
	};
	bends.slice(1).forEach((q, i) => {
		const p = bends[i];
		const sheet = [
			at(p, arch(p)),
			at(q, arch(q)),
			at(q, rib(q)),
			at(p, rib(p))
		];
		maker.face("Carved stone", sheet);
		maker.face("Carved stone", [...sheet].reverse());
		const back = [
			at(p, rib(p)),
			at(q, rib(q)),
			at(q, rib(q), -RIB.half),
			at(p, rib(p), -RIB.half)
		];
		maker.face("Carved stone", inner === a ? back.reverse() : back);
	});
	const { springing } = vaultHeights(floorsHigh);
	const under = (k) => springing + (rib(FOOT$2.to) - RIB.deep - springing) * (1 - k) / (1 - FOOT$2.to);
	const foot = [FOOT$2.to, ...bends.filter((k) => k > FOOT$2.to + 1e-6)];
	foot.slice(1).forEach((q, i) => {
		const p = foot[i];
		for (const side of [1, -1]) {
			const cheek = [
				at(p, under(p), side * FOOT$2.half),
				at(q, under(q), side * FOOT$2.half),
				at(q, rib(q), side * FOOT$2.half),
				at(p, rib(p), side * FOOT$2.half)
			];
			maker.face("Carved stone", inner === a === side > 0 ? cheek.reverse() : cheek);
		}
	});
	const sole = [
		at(FOOT$2.to, under(FOOT$2.to), -FOOT$2.half),
		at(1, under(1), -FOOT$2.half),
		at(1, under(1), FOOT$2.half),
		at(FOOT$2.to, under(FOOT$2.to), FOOT$2.half)
	];
	maker.face("Carved stone", inner === a ? sole.reverse() : sole);
	const line = half.map(({ k, z }) => ({
		at: along(inner.at, outer.at, k),
		z: base + z
	}));
	ribAlong(maker, inner === a ? line : line.reverse(), n, {
		freeEnd: inner === a ? "end" : "start",
		isSeenOver: true
	});
}
/**
* Half of a rib along an open edge, the half that is in the cell on its left: its underside and the side that the cell
* sees. A free end is closed. Its back is closed too where the cell's web is higher and one can see over the rib.
*/
function ribAlong(maker, line, n, { freeEnd, isSeenOver = false } = {}) {
	const on = ({ at: [x, y], z }, into, down) => [
		x + n[0] * into,
		y + n[1] * into,
		z - down
	];
	const { into, deep } = ALONG$1;
	line.slice(1).forEach((q, j) => {
		const p = line[j];
		maker.face("Carved stone", [
			on(p, 0, deep),
			on(p, into, deep),
			on(q, into, deep),
			on(q, 0, deep)
		]);
		maker.face("Carved stone", [
			on(q, into, deep),
			on(p, into, deep),
			on(p, into, 0),
			on(q, into, 0)
		]);
		if (isSeenOver) maker.face("Carved stone", [
			on(q, 0, 0),
			on(q, into, 0),
			on(p, into, 0),
			on(p, 0, 0)
		]);
	});
	if (freeEnd === void 0) return;
	for (const which of freeEnd === "both" ? ["start", "end"] : [freeEnd]) {
		const last = which === "end" ? line.at(-1) : line[0];
		const end = [
			on(last, 0, deep),
			on(last, 0, 0),
			on(last, into, 0),
			on(last, into, deep)
		];
		maker.face("Carved stone", which === "end" ? end.reverse() : end);
	}
}
/**
* A vault over a cell, its floor at `base`. `isOpen` says which edges have no wall under them: those get a rib along
* them, half in each cell. Over a column, `reachAt` its corner, the ribs and the arches start on the rim of its abacus.
*/
function vault(maker, outline, centre, base, floorsHigh, isOpen, reachAt = NO_REACH) {
	const { crown } = vaultHeights(floorsHigh);
	const corners = vaultCorners(outline, centre, floorsHigh, reachAt);
	const isSmall = outline.length > 5;
	const stops = isSmall ? ARCH_STOPS : archStops(4);
	const rows = isSmall ? [
		0,
		.5,
		1
	] : [
		0,
		1 / 3,
		2 / 3,
		1
	];
	const isPushedIn = (i) => [i + corners.length - 1, i + 1].some((k) => inLine(corners[k % corners.length].at, corners[(k + 1) % corners.length].at, centre));
	/** Whether the web from corner `i` to the next goes along its ribs through their own places. */
	const hasRim = (i) => (corners[i % corners.length].rim > 0 || corners[(i + 1) % corners.length].rim > 0) && !isPushedIn(i % corners.length);
	const onRib = (corner, share) => corner.rim + (1 - corner.rim) * share;
	const n = corners.length;
	const isSheet = (j) => !inLine(corners[j % n].at, corners[(j + 1) % n].at, centre);
	const plainBase = (j) => [...rows, ...[corners[j % n], corners[(j + 1) % n]].filter(({ rim }) => rim > 0).map(({ rim }) => rim)];
	/** A corner with a rim between a web that goes along its rib and one beside an octagon. */
	const isBetween = (c) => corners[c % n].rim > 0 && [c + n - 1, c].some((j) => isSheet(j) && hasRim(j)) && [c + n - 1, c].some((j) => isSheet(j) && !hasRim(j));
	const shares = [.../* @__PURE__ */ new Set([...RIM_ROWS, ...corners.flatMap((corner, c) => (isBetween(c) ? [c + n - 1, c].filter((j) => isSheet(j) && !hasRim(j)) : []).flatMap((j) => plainBase(j).filter((k) => k > corner.rim + 1e-9 && k < 1).map((k) => (k - corner.rim) / (1 - corner.rim))))])].sort((p, q) => p - q);
	const plainRows = (j) => [.../* @__PURE__ */ new Set([...plainBase(j), ...[j, j + 1].filter((c) => isBetween(c)).flatMap((c) => shares.map((share) => onRib(corners[c % n], share)))])].sort((p, q) => p - q);
	/** Where a corner's rib is drawn through: the rows of the webs on either side of it. */
	const ribStepsAt = (i) => {
		const own = corners[i];
		const [left, right] = [hasRim(i + corners.length - 1), hasRim(i)];
		if (!left && !right) return RIB_STOPS;
		const along = (isRim, edge) => isRim ? shares.map((share) => onRib(own, share)) : plainRows(edge);
		return [...new Set([...along(left, i + corners.length - 1), ...along(right, i)].filter((k) => k >= own.rim))].sort((p, q) => p - q);
	};
	corners.forEach((a, i) => {
		const b = corners[(i + 1) % corners.length];
		if (inLine(a.at, b.at, centre)) {
			if (isOpen(i)) fillBesideOctagon(maker, a, b, centre, base, floorsHigh);
			return;
		}
		const length = distance(a.at, b.at);
		const middle = along(a.at, b.at, .5);
		const [from, to] = [reachAt(a.at), reachAt(b.at)].map((reach) => Math.min(reach, length / 4));
		const line0 = edgeLine(length, floorsHigh, a.foot, b.foot, from, to);
		const edgeAt = (corner, k) => line0(corner === a ? k / 2 : 1 - k / 2);
		/** On the web: `mu` from the edge's middle (0) to a corner (1), and `lambda` from the vault's middle to the edge. */
		const web = (corner, mu, lambda) => {
			const course = lambda * mu;
			const t = course > 1 - 1e-9 ? 0 : (1 - lambda) / (1 - course);
			return [
				centre[0] + lambda * (middle[0] - centre[0] + mu * (corner.at[0] - middle[0])),
				centre[1] + lambda * (middle[1] - centre[1] + mu * (corner.at[1] - middle[1])),
				base + edgeAt(corner, 1 - course) * (1 - t) + corner.rib(1 - course) * t
			];
		};
		const { springing: spring } = vaultHeights(floorsHigh);
		const own = isOpen(i) === true ? ARCH_STOPS : stops;
		const fromRim = (corner, rim) => rim > 1e-6 && corner.foot <= spring + 1e-6 ? [0, ...own.map((k) => rim + (1 - rim) * k)] : [...own];
		const [stopsA, stopsB] = [fromRim(a, from / (length / 2)), fromRim(b, to / (length / 2))];
		const sheet = (hasRim(i) ? [() => 0, ...shares.map((share) => (corner, mu) => mu * onRib(corner, share) + (1 - mu) * (onRib(a, share) + onRib(b, share)) / 2)] : plainRows(i).map((inward) => () => inward)).map((inward) => [...stopsB.map((k) => web(b, 1 - k, 1 - inward(b, 1 - k))), ...stopsA.slice(0, -1).reverse().map((k) => web(a, 1 - k, 1 - inward(a, 1 - k)))]);
		maker.sheetThrough("Carved stone", sheet);
		if (isPushedIn(i)) for (const k of [0, sheet[0].length - 2]) {
			const lifted = [
				sheet[1][k + 1],
				sheet[0][k + 1],
				sheet[0][k]
			].map(([x, y, z]) => [
				x,
				y,
				z + BACK
			]);
			maker.face("Carved stone", lifted);
		}
		const open = isOpen(i);
		if (open === false) return;
		const n = leftOf$1(direction(a.at, b.at));
		if (open !== true) {
			const { along: half } = besideOctagon(floorsHigh);
			const [first, second] = open;
			if (first) ribAlong(maker, half.map(({ k, z }) => ({
				at: along(a.at, b.at, k / 2),
				z: base + z
			})), n, { freeEnd: "end" });
			if (second) ribAlong(maker, half.map(({ k, z }) => ({
				at: along(b.at, a.at, k / 2),
				z: base + z
			})).reverse(), n, { freeEnd: "start" });
			return;
		}
		const { springing } = vaultHeights(floorsHigh);
		const isRaised = Math.max(a.foot, b.foot) > springing + 1e-6;
		const arch = isRaised ? edgeLine(length, floorsHigh, springing, springing, from, to) : line0;
		const [ua, ub] = [from / length, 1 - to / length];
		const um = (ua + ub) / 2;
		const line = [...own.map((k) => ua + (um - ua) * k), ...own.slice(0, -1).reverse().map((k) => ub - (ub - um) * k)].map((u) => [u, arch(u)]);
		const webLine = line.map(([u]) => [u, line0(u)]);
		const on = ([k, z], into, down) => {
			const [x, y] = along(a.at, b.at, k);
			return [
				x + n[0] * into,
				y + n[1] * into,
				base + z - down
			];
		};
		line.slice(1).forEach((q, j) => {
			const p = line[j];
			if (isRaised) maker.face("Carved stone", [
				on(q, 0, 0),
				on(p, 0, 0),
				on(webLine[j], 0, 0),
				on(webLine[j + 1], 0, 0)
			]);
		});
		const closed = ua > 1e-6 && ub < 1 - 1e-6 ? "both" : ua > 1e-6 ? "start" : ub < 1 - 1e-6 ? "end" : void 0;
		ribAlong(maker, line.map(([k, z]) => ({
			at: along(a.at, b.at, k),
			z: base + z
		})), n, {
			isSeenOver: isRaised,
			freeEnd: closed
		});
	});
	corners.forEach(({ at, rib, rim }, i) => {
		const d = direction(at, centre);
		const n = leftOf$1(d);
		const size = distance(at, centre);
		const on = (k, side, down) => [
			at[0] + d[0] * k * size + n[0] * side,
			at[1] + d[1] * k * size + n[1] * side,
			base + rib(k) - down
		];
		const steps = ribStepsAt(i);
		steps.slice(1).forEach((q, j) => {
			const p = steps[j];
			const { half, deep } = RIB;
			maker.face("Carved stone", [
				on(q, -half, deep),
				on(p, -half, deep),
				on(p, half, deep),
				on(q, half, deep)
			]);
			maker.face("Carved stone", [
				on(p, half, deep),
				on(q, half, deep),
				on(q, half, 0),
				on(p, half, 0)
			].reverse());
			maker.face("Carved stone", [
				on(q, -half, deep),
				on(p, -half, deep),
				on(p, -half, 0),
				on(q, -half, 0)
			].reverse());
		});
		if (rim > 0) {
			const { half, deep } = RIB;
			maker.face("Carved stone", [
				on(rim, -half, 0),
				on(rim, half, 0),
				on(rim, half, deep),
				on(rim, -half, deep)
			]);
		}
	});
	const ring = [
		0,
		1,
		2,
		3,
		4,
		5
	].map((i) => [
		centre[0] + .12 * Exact.cos(i * Math.PI / 3),
		centre[1] + .12 * Exact.sin(i * Math.PI / 3),
		base + crown - RIB.deep
	]);
	const tip = [...centre, base + crown - RIB.deep - .07];
	ring.forEach((p, i) => maker.face("Carved stone", [
		ring[(i + 1) % 6],
		p,
		tip
	]));
}
/** Boards on beams. The beams run along the plan's diagonal `way`, cut to the cell. */
function timberCeiling(maker, outline, centre, height, way) {
	maker.level("Plank floor", centre, outline, height, true);
	const n = leftOf$1(way);
	for (const aside of [-.43, .43]) {
		const on = [centre[0] + n[0] * aside, centre[1] + n[1] * aside];
		const cuts = outline.flatMap((p, i) => {
			const q = outline[(i + 1) % outline.length];
			const [ex, ey] = [q[0] - p[0], q[1] - p[1]];
			const cross = way[0] * ey - way[1] * ex;
			if (Math.abs(cross) < 1e-9) return [];
			const s = ((p[0] - on[0]) * way[1] - (p[1] - on[1]) * way[0]) / cross;
			return s >= 0 && s < 1 ? [((p[0] - on[0]) * ey - (p[1] - on[1]) * ex) / cross] : [];
		}).sort((a, b) => a - b);
		for (let i = 0; i + 1 < cuts.length; i += 2) {
			const at = (s, side, z) => [
				on[0] + way[0] * s + n[0] * side,
				on[1] + way[1] * s + n[1] * side,
				z
			];
			const [a, b, half, low] = [
				cuts[i],
				cuts[i + 1],
				.06,
				height - .13
			];
			maker.face("Rough timber", [
				at(a, half, low),
				at(b, half, low),
				at(b, -half, low),
				at(a, -half, low)
			]);
			maker.face("Rough timber", [
				at(b, half, low),
				at(a, half, low),
				at(a, half, height),
				at(b, half, height)
			]);
			maker.face("Rough timber", [
				at(a, -half, low),
				at(b, -half, low),
				at(b, -half, height),
				at(a, -half, height)
			]);
		}
	}
}
// ../edsaperia/castle/src/castle/footprint.ts
var cornersOf$1 = ({ at: [x, y], run: [rx, ry], long, wide }) => [
	[1, 1],
	[-1, 1],
	[-1, -1],
	[1, -1]
].map(([a, b]) => [x + rx * long * a - ry * wide * b, y + ry * long * a + rx * wide * b]);
/**
* Whether two rectangles overlap: they do unless a line along a side of either has them on its two sides. It is asked
* hundreds of thousands of times for each castle, so it makes no lists and takes no square roots.
*/
function overlaps(one, other) {
	const [ax, ay] = one.run;
	const [bx, by] = other.run;
	const dx = other.at[0] - one.at[0];
	const dy = other.at[1] - one.at[1];
	const reach = one.long + one.wide + other.long + other.wide;
	if (dx * dx + dy * dy > reach * reach) return false;
	const along = Math.abs(ax * bx + ay * by);
	const across = Math.abs(ax * by - ay * bx);
	return Math.abs(dx * ax + dy * ay) < one.long + other.long * along + other.wide * across && Math.abs(dy * ax - dx * ay) < one.wide + other.long * across + other.wide * along && Math.abs(dx * bx + dy * by) < other.long + one.long * along + one.wide * across && Math.abs(dy * bx - dx * by) < other.wide + one.long * across + one.wide * along;
}
/** How far a point is from a rectangle. */
function away({ at, run, long, wide }, [x, y]) {
	const [dx, dy] = [x - at[0], y - at[1]];
	return Math.hypot(Math.max(0, Math.abs(dx * run[0] + dy * run[1]) - long), Math.max(0, Math.abs(dx * run[1] - dy * run[0]) - wide));
}
var strip = (from, to, wide) => ({
	at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2],
	run: distance(from, to) > 1e-6 ? direction(from, to) : [1, 0],
	long: distance(from, to) / 2,
	wide
});
metres(1.6);
metres(1.75);
var BODY_RADIUS = metres(.25);
/** The highest step taken without stopping: about two stairs, or a high kerb. Anything taller is a wall. */
var STEP_HEIGHT = metres(.4);
metres(.55);
metres(1.4);
metres(3.5);
metres(.9);
metres(Math.sqrt(9.81));
metres(.3);
metres(14);
metres(9.81);
metres(30);
metres(1);
metres(.5);
/** The bars and the loose wall, as ways in walls that nobody walks through. A cell's are as wide as its side allows. */
function dungeonGrilles({ dungeon }) {
	if (!dungeon) return [];
	const { floor, cells, breach } = dungeon;
	const wayOf = (edge) => distance(...edge) < 1.5 ? "grille" : "greatGrille";
	return [...cells.map(({ from, cell, edge }) => ({
		floor,
		between: [from, cell],
		edge,
		way: wayOf(edge),
		kind: "cell bars"
	})), ...breach ? [{
		floor,
		between: [breach.cell, breach.from],
		edge: breach.edge,
		way: "grille",
		kind: "loose stones"
	}] : []];
}
// ../edsaperia/castle/src/nicheFitting.ts
/** How far out from the niche's back each stands, and how high its flame is over its foot, if it has one. */
/**
* How far a niche's back is from the middle of its wall: a little short of it, so that what the room behind has in its
* own half of the wall, such as the foot of a vault, never shows in the niche.
*/
var NICHE_BACK = .055;
metres(.085), metres(.2), metres(.075);
// ../edsaperia/castle/src/architecture/stairs.ts
var NEWEL_RADIUS = .13;
var SPIRAL_STEPS_PER_SIDE = 3;
/** Where a ray from the centre leaves a convex outline. */
function rayEnd(outline, centre, angle) {
	const d = [Exact.cos(angle), Exact.sin(angle)];
	let reach = 1e400;
	outline.forEach((p, i) => {
		const q = outline[(i + 1) % outline.length];
		const e = [q[0] - p[0], q[1] - p[1]];
		const cross = d[0] * e[1] - d[1] * e[0];
		if (cross > 1e-12) reach = Math.min(reach, ((p[0] - centre[0]) * e[1] - (p[1] - centre[1]) * e[0]) / cross);
	});
	return [centre[0] + d[0] * reach, centre[1] + d[1] * reach];
}
/**
* One turn of a spiral stair in an octagon: a level landing on the side `landing`, where the doors are, then three
* steps to each of the other seven sides, up to the next floor's landing.
*/
function spiralSteps(octagon, centre, landing) {
	const inner = insetOutline(octagon, WALL_THICKNESS);
	const corner = inner[(landing + 1) % inner.length];
	const start = Exact.atan2(corner[1] - centre[1], corner[0] - centre[0]);
	const wedge = (from, to) => [
		...[
			from,
			(from + to) / 2,
			to
		].map((angle) => [centre[0] + NEWEL_RADIUS * Exact.cos(angle), centre[1] + NEWEL_RADIUS * Exact.sin(angle)]),
		rayEnd(inner, centre, to),
		rayEnd(inner, centre, from)
	];
	const count = 21;
	const turn = Math.PI / 4 / SPIRAL_STEPS_PER_SIDE;
	const riser = 2 / 22;
	return {
		steps: Array.from({ length: count }, (_, i) => ({
			top: riser * (i + 1),
			outline: wedge(start + i * turn, start + (i + 1) * turn)
		})),
		landing: {
			top: 2,
			outline: wedge(start - Math.PI / 4, start)
		}
	};
}
// ../edsaperia/castle/src/architecture/battlements.ts
var PARAPET_THICKNESS = .1;
var CRENEL_SILL = .3;
var MERLON_TOP = .65;
/** How much of each repeat is crenel (the gap); the rest is merlon (the upright). */
var CRENEL_SHARE = .4;
var TARGET_REPEAT = .55;
/**
* The crenels of an edge, as [start, end] along it. The edge is a whole number of repeats, each a crenel between two
* half merlons, so a merlon always turns the corner: 2 repeats of 0.5 on an edge of 1, 3 of 0.569 on the longer edge.
*/
function crenels(edge) {
	const count = Math.max(1, Math.round(edge / TARGET_REPEAT));
	const repeat = edge / count;
	const half = repeat * CRENEL_SHARE / 2;
	return Array.from({ length: count }, (_, i) => [(i + .5) * repeat - half, (i + .5) * repeat + half]);
}
// ../edsaperia/castle/src/castle/halfWall.ts
function frameOf$1(from, to, base) {
	const d = direction(from, to);
	const n = leftOf$1(d);
	return {
		length: Math.hypot(to[0] - from[0], to[1] - from[1]),
		at: (s, t, z) => [
			from[0] + d[0] * s + n[0] * t,
			from[1] + d[1] * s + n[1] * t,
			base + z
		]
	};
}
/** An upright face, seen from inside the cell. */
function panel(maker, material, { at }, s0, s1, into, z0, z1) {
	if (s1 - s0 > 1e-6 && z1 - z0 > 1e-6) maker.face(material, [
		at(s1, into, z0),
		at(s0, into, z0),
		at(s0, into, z1),
		at(s1, into, z1)
	]);
}
/** A square bar along a side, its back against the wall at `from`: front, top, underside and ends. */
function bar(maker, material, frame, [s0, s1], [from, to], [z0, z1], faces = {}) {
	const { at } = frame;
	panel(maker, material, frame, s0, s1, to, z0, z1);
	if (faces.top ?? true) maker.face(material, [
		at(s0, from, z1),
		at(s1, from, z1),
		at(s1, to, z1),
		at(s0, to, z1)
	]);
	if (faces.under) maker.face(material, [
		at(s0, to, z0),
		at(s1, to, z0),
		at(s1, from, z0),
		at(s0, from, z0)
	]);
	if (faces.back) maker.face(material, [
		at(s0, from, z0),
		at(s1, from, z0),
		at(s1, from, z1),
		at(s0, from, z1)
	]);
	if (faces.ends) {
		maker.face(material, [
			at(s0, to, z0),
			at(s0, from, z0),
			at(s0, from, z1),
			at(s0, to, z1)
		]);
		maker.face(material, [
			at(s1, from, z0),
			at(s1, to, z0),
			at(s1, to, z1),
			at(s1, from, z1)
		]);
	}
}
/** The line round a hole, from the foot of its near side over the top to the foot of its far side, as [along, height]. */
function holeLine(length, { width, springing, top, sill, opensAbove }, stops = 5) {
	const [middle, half] = [length / 2, width / 2];
	if (opensAbove) return [
		[middle - half, sill],
		[middle - half, FLOOR$3],
		[middle + half, FLOOR$3],
		[middle + half, sill]
	];
	const rise = archStops(stops).map((k) => [k * half, springing + archHeight(k * half, half, top - springing)]);
	return [
		[middle - half, sill],
		...rise.map(([x, z]) => [middle - half + x, z]),
		...rise.slice(0, -1).reverse().map(([x, z]) => [middle + half - x, z]),
		[middle + half, sill]
	];
}
var GLASS = .006;
/** The moulding round a hole. */
var SURROUND = {
	width: .065,
	proud: .03
};
function halfWall(maker, frame, { material, mitres, hole, glass, surround = true, foot = 0, thickness = HALF_WALL, bands = [], onlyOver = false }) {
	const { length, at } = frame;
	const [start, end] = [mitres[0] * thickness, length - mitres[1] * thickness];
	const upright = (s0, s1, z0, z1) => {
		const heights = [
			z0,
			...bands.filter((z) => z > z0 + .01 && z < z1 - .01),
			z1
		];
		heights.slice(1).forEach((top, i) => panel(maker, material, frame, s0, s1, thickness, heights[i], top));
	};
	if (!hole) {
		upright(start, end, foot, FLOOR$3);
		return;
	}
	const line = holeLine(length, hole);
	const [left, right] = [line[0][0], line.at(-1)[0]];
	if (!onlyOver) {
		upright(start, left, foot, FLOOR$3);
		upright(right, end, foot, FLOOR$3);
		upright(left, right, foot, hole.sill);
	}
	const over = line.slice(1, -1);
	if (!hole.opensAbove) over.slice(1).forEach(([s, z], i) => {
		const [r, y] = over[i];
		maker.face(material, [
			at(s, thickness, z),
			at(r, thickness, y),
			at(r, thickness, FLOOR$3),
			at(s, thickness, FLOOR$3)
		]);
	});
	const dressed = "Carved stone";
	const front = surround && thickness > 0 ? thickness + SURROUND.proud : thickness;
	const round = hole.sill > 0 && !hole.opensBelow && !onlyOver ? [...line, line[0]] : line;
	const isCut = (i) => hole.opensAbove && i === 2;
	round.slice(1).forEach(([s, z], i) => {
		if (isCut(i + 1)) return;
		const [r, y] = round[i];
		if (front > 0) maker.face(dressed, [
			at(r, front, y),
			at(s, front, z),
			at(s, 0, z),
			at(r, 0, y)
		]);
	});
	if (glass) {
		const middle = length / 2;
		line.slice(1).forEach(([s, z], i) => {
			const [r, y] = line[i];
			const corners = [
				[middle, hole.sill],
				[r, y],
				[s, z]
			];
			maker.picture(glass.material, corners.map(([along, height]) => at(along, GLASS, height)), (k) => glass.pictureAt(...corners[k]));
		});
	}
	if (front === thickness) return;
	const outer = round.map(([s, z], i) => {
		const [p, q] = [round[Math.max(0, i - 1)], round[Math.min(round.length - 1, i + 1)]];
		const isRing = round.length > line.length;
		const [before, after] = isRing && (i === 0 || i === round.length - 1) ? [round[round.length - 2], round[1]] : [p, q];
		const [ds, dz] = [after[0] - before[0], after[1] - before[1]];
		const size = Math.hypot(ds, dz) || 1;
		const corner = isRing && (i === 0 || i === round.length - 1 || i === round.length - 2) ? Math.SQRT2 : 1;
		return [s - dz / size * SURROUND.width * corner, z + ds / size * SURROUND.width * corner];
	});
	round.slice(1).forEach(([s, z], i) => {
		if (isCut(i + 1)) return;
		const [r, y] = round[i];
		const [[os, oz], [or, oy]] = [outer[i + 1], outer[i]];
		maker.face(dressed, [
			at(s, front, z),
			at(r, front, y),
			at(or, front, oy),
			at(os, front, oz)
		]);
		maker.face(dressed, [
			at(os, front, oz),
			at(or, front, oy),
			at(or, thickness, oy),
			at(os, thickness, oz)
		]);
	});
}
function cornerOf(before, at, after) {
	const from = Exact.atan2(after[1] - at[1], after[0] - at[0]);
	let to = Exact.atan2(before[1] - at[1], before[0] - at[0]);
	while (to <= from + 1e-9) to += 2 * Math.PI;
	return {
		at,
		from,
		to
	};
}
/** The part of a round pier in one cell. `profile` gives its [radius, height] from the bottom up. */
function pier(maker, material, { at: [x, y], from, to }, base, profile) {
	const count = Math.max(1, Math.round((to - from) / (Math.PI / 4)));
	const angles = Array.from({ length: count + 1 }, (_, i) => from + (to - from) * i / count);
	const place = (angle, [r, z]) => [
		x + r * Exact.cos(angle),
		y + r * Exact.sin(angle),
		base + z
	];
	for (let i = 1; i < angles.length; i++) for (let j = 1; j < profile.length; j++) {
		const [low, high] = [profile[j - 1], profile[j]];
		maker.face(material, [
			place(angles[i - 1], low),
			place(angles[i], low),
			place(angles[i], high),
			place(angles[i - 1], high)
		]);
	}
}
var plainPier = (radius, from, to, isCapped = false) => [
	[radius, from],
	[radius, to],
	...isCapped ? [[0, to + radius * .9]] : []
];
/** How far a shaft's capital and abacus reach out past the shaft. */
var CAPITAL_FLARE = .05;
/** A shaft with a base and a capital. */
var shaft = (radius, from, to) => [
	[radius + .05, from],
	[radius + .05, from + .1],
	[radius, from + .17],
	[radius, to - .2],
	[radius + .02, to - .17],
	[radius, to - .14],
	[radius + CAPITAL_FLARE, to - .03],
	[radius + CAPITAL_FLARE, to],
	[0, to]
];
/** A battlement or a plain parapet along a side, standing inside the cell. */
function lowWall(maker, frame, kind) {
	const { length } = frame;
	const deep = [0, PARAPET_THICKNESS];
	if (kind === "parapet") {
		bar(maker, "Ashlar wall", frame, [0, length], deep, [0, PARAPET$1], { back: true });
		return;
	}
	bar(maker, "Ashlar wall", frame, [0, length], deep, [0, CRENEL_SILL], { back: true });
	const stops = [
		0,
		...crenels(length).flat(),
		length
	];
	for (let i = 0; i < stops.length; i += 2) bar(maker, "Ashlar wall", frame, [stops[i], stops[i + 1]], deep, [CRENEL_SILL, MERLON_TOP], {
		back: true,
		ends: true
	});
}
// ../edsaperia/castle/src/castle/stairs.ts
/** The side of a spiral stair's octagon that its doors are on, for the turn from this floor. */
function landingOf({ openings }, floor, { cell, centre }) {
	const { edge: [p, q] } = openings.find((opening) => opening.floor === floor && opening.between.includes(cell.id));
	const out = [(p[0] + q[0]) / 2 - centre[0], (p[1] + q[1]) / 2 - centre[1]];
	const size = Math.hypot(...out);
	return cell.outline.findIndex((_, i) => facesTowards(cell.outline, i, [out[0] / size, out[1] / size]));
}
/** Over the floor at `base`, once round to the floor above. `landing` is the side of the octagon its doors are on. With `goesOn`, another turn begins at its upper landing. */
function spiralFlight(maker, octagon, centre, landing, base, goesOn = false) {
	const { steps, landing: top } = spiralSteps(octagon, centre, landing);
	const riser = steps[0].top;
	for (const step of [...steps, top]) {
		const [low, high] = [base + Math.max(0, step.top - riser - .07), base + step.top];
		const outline = [...step.outline].reverse();
		const at = (z) => outline.map(([x, y]) => [
			x,
			y,
			z
		]);
		maker.face("Carved stone", at(high));
		if (step.top > riser) maker.face("Carved stone", at(low).reverse());
		for (const i of [1, 4]) {
			const [p, q] = [outline[i], outline[(i + 1) % outline.length]];
			maker.face("Carved stone", [
				[...p, low],
				[...q, low],
				[...q, high],
				[...p, high]
			]);
		}
	}
	pier(maker, "Carved stone", {
		at: centre,
		from: 0,
		to: 2 * Math.PI
	}, base, plainPier(NEWEL_RADIUS, 0, FLOOR$3 + PARAPET$1 + .12, true));
	if (goesOn) return;
	const [inner, outer] = [top.outline[2], top.outline[3]];
	guard(maker, inner, outer, base + FLOOR$3);
}
/** A thin low wall between two places, down to the underside of the landing it guards. */
function guard(maker, p, q, base) {
	const n = leftOf$1(direction(p, q));
	const half = .035;
	const at = ([x, y], side, z) => [
		x + n[0] * side,
		y + n[1] * side,
		base + z
	];
	const [low, high] = [-.16, PARAPET$1];
	maker.face("Carved stone", [
		at(q, half, low),
		at(p, half, low),
		at(p, half, high),
		at(q, half, high)
	]);
	maker.face("Carved stone", [
		at(p, -.035, low),
		at(q, -.035, low),
		at(q, -.035, high),
		at(p, -.035, high)
	]);
	maker.face("Carved stone", [
		at(p, -.035, high),
		at(q, -.035, high),
		at(q, half, high),
		at(p, half, high)
	]);
}
/** A straight flight over two cells, from the middle of the edge at its foot to the middle of the edge at its head. */
function straightFlight(maker, foot, head, width, base) {
	const n = leftOf$1(direction(foot, head));
	const half = width / 2 - HALF_WALL;
	const at = (k, side, z) => {
		const [x, y] = along(foot, head, k);
		return [
			x + n[0] * side,
			y + n[1] * side,
			base + z
		];
	};
	for (let i = 0; i < 20; i++) {
		const [near, far] = [i / 20, (i + 1) / 20];
		const [low, high] = [near * FLOOR$3, far * FLOOR$3];
		maker.face("Carved stone", [
			at(near, half, low),
			at(near, -half, low),
			at(near, -half, high),
			at(near, half, high)
		]);
		maker.face("Carved stone", [
			at(near, half, high),
			at(near, -half, high),
			at(far, -half, high),
			at(far, half, high)
		]);
	}
}
/** The height of the step of a spiral stair's turn from this floor that is before a side of its octagon, if a step is. */
function stepBefore(plan, cell, floor, side) {
	if (!plan.stairs.some(({ kind, bottom }) => kind === "spiral" && bottom.floor === floor && bottom.cell === cell.id)) return void 0;
	const { centre } = cell;
	const angleOf = ([x, y]) => Exact.atan2(y - centre[1], x - centre[0]);
	const at = angleOf([(side.from[0] + side.to[0]) / 2, (side.from[1] + side.to[1]) / 2]);
	const off = (angle) => Math.abs(Exact.atan2(Exact.sin(angle - at), Exact.cos(angle - at)));
	const { steps } = spiralSteps(cell.cell.outline, centre, landingOf(plan, floor, cell));
	const [nearest] = steps.map(({ top, outline: [, middle] }) => ({
		top,
		by: off(angleOf(middle))
	})).sort((a, b) => a.by - b.by);
	return nearest.by < .2 ? nearest.top : void 0;
}
// ../edsaperia/castle/src/furnitureFitting.ts
/**
* The sizes of the furniture of a castle's chambers, and which size of each fits a space. Plain numbers in grid units
* (2 m), so that a room can be furnished without drawing anything (docs/FURNITURE.md). `src/props/beds.ts`,
* `cabinets.ts`, `pastimes.ts`, `washing.ts`, `kitchen.ts`, `stores.ts`, `library.ts` and `stables.ts` make them.
*/
var HANGINGS = [
	"Red",
	"Blue",
	"Green"
];
var MAKINGS = {
	"Four-poster bed": {
		designs: HANGINGS,
		widths: [1.9, 1.5],
		depth: 2.2,
		height: 2.3,
		front: .55,
		sides: .5
	},
	"Canopy bed": {
		designs: HANGINGS,
		widths: [1.6, 1.3],
		depth: 2.1,
		height: 2.2,
		front: .55,
		sides: .5
	},
	"Single bed": {
		designs: HANGINGS,
		widths: [.95],
		depth: 2,
		height: 1.05,
		front: .5,
		sides: .5,
		isOneSided: true
	},
	"Truckle bed": {
		designs: HANGINGS,
		widths: [.8],
		depth: 1.75,
		height: .5,
		front: .4,
		sides: .5,
		isOneSided: true
	},
	"Day bed": {
		designs: HANGINGS,
		widths: [1.9, 1.7],
		depth: .8,
		height: .85,
		front: .55
	},
	Chest: {
		designs: ["Iron-banded", "Carved"],
		widths: [1.2, .95],
		depth: .55,
		height: .62,
		front: .5
	},
	Dresser: {
		designs: ["With drawers", "With plates"],
		widths: [1.5, 1.1],
		depth: .5,
		height: 1.95,
		lower: { "With drawers": 1.01 },
		front: .55
	},
	Wardrobe: {
		designs: ["Carved", "Painted"],
		widths: [1.65, 1.1],
		depth: .62,
		height: 2.1,
		front: .6
	},
	Desk: {
		designs: [
			"Books and candles",
			"Papers",
			"A small globe"
		],
		widths: [1.5, 1.2],
		depth: 1.12,
		height: 1.15,
		lower: {
			"Books and candles": 1.12,
			Papers: 1.1
		},
		front: .35
	},
	"Console table": {
		designs: ["Candlesticks", "A vase"],
		widths: [1.3, 1],
		depth: .4,
		height: 1.25,
		lower: { Candlesticks: 1.19 },
		front: .5
	},
	Vanity: {
		designs: ["Round mirror", "Arched mirror"],
		widths: [1.15],
		depth: .9,
		height: 1.6,
		front: .35
	},
	Washstand: {
		designs: ["Basin and ewer", "Stone sink"],
		widths: [.75],
		depth: .5,
		height: 1.2,
		lower: { "Basin and ewer": 1.09 },
		front: .5
	},
	Bath: {
		designs: ["Wooden tub", "Copper bath"],
		widths: [1.6],
		depth: .85,
		height: .78,
		front: .5
	},
	"Folding screen": {
		designs: ["Flowers"],
		widths: [1.5, 1.2],
		depth: .42,
		height: 1.75,
		front: .4
	},
	"Chess table": {
		designs: ["Set out", "A game begun"],
		widths: [1.87],
		depth: .7,
		height: 1.06,
		front: .35,
		isFree: true
	},
	"Card table": {
		designs: ["Round", "Square"],
		widths: [1.6],
		depth: 1.6,
		height: 1.03,
		front: .35,
		isFree: true
	},
	Globe: {
		designs: ["On a stand"],
		widths: [.75],
		depth: .75,
		height: 1.2,
		front: .45
	},
	"Kitchen hearth": {
		designs: ["Spit and cauldron", "Great spit"],
		widths: [2.6, 2.1],
		depth: 1.05,
		height: 3.66,
		lower: { "Spit and cauldron": 2.3 },
		deeper: { "Great spit": 1.38 },
		front: .75
	},
	"Bread oven": {
		designs: ["Domed"],
		widths: [1.5],
		depth: 1.2,
		height: 1.9,
		front: .6
	},
	"Work table": {
		designs: ["Bread and dough", "Vegetables"],
		widths: [
			2.6,
			2,
			1.5
		],
		depth: .85,
		height: 1.14,
		front: .45,
		isFree: true
	},
	"Pan rack": {
		designs: ["Copper pans", "Onions and herbs"],
		widths: [1.7, 1.2],
		depth: .5,
		height: 1.95,
		front: .5
	},
	"Water butt": {
		designs: ["With a ladle"],
		widths: [.75],
		depth: .75,
		height: 1,
		front: .45
	},
	Barrels: {
		designs: ["Standing", "On a rack"],
		widths: [1.5, .75],
		depth: .75,
		height: 1.5,
		lower: { Standing: .95 },
		front: .45
	},
	Sacks: {
		designs: ["Grain", "Flour"],
		widths: [1.4, .85],
		depth: .75,
		height: .95,
		front: .45
	},
	Crates: {
		designs: ["Apples", "Roots"],
		widths: [1.4, .8],
		depth: .65,
		height: 1.05,
		front: .45
	},
	"Bottle rack": {
		designs: ["Wine"],
		widths: [1.4, .95],
		depth: .4,
		height: 1.7,
		front: .5
	},
	Ropes: {
		designs: ["On pegs"],
		widths: [1.1],
		depth: .6,
		height: 1.6,
		front: .45
	},
	Firewood: {
		designs: ["Split logs"],
		widths: [1.6, 1.1],
		depth: .5,
		height: 1.1,
		front: .45
	},
	"Clock frame": {
		designs: ["Iron"],
		widths: [1.2],
		depth: .8,
		height: 2.45,
		front: .75
	},
	"Tall bookcase": {
		designs: ["Books", "Books and scrolls"],
		widths: [
			2.1,
			1.5,
			1
		],
		depth: .38,
		height: 2.38,
		front: .5
	},
	"Bookcase and ladder": {
		designs: ["Books"],
		widths: [2.1, 1.5],
		depth: .9,
		height: 2.38,
		front: .4
	},
	"Reading table": {
		designs: ["Open books", "Maps"],
		widths: [2.2, 1.7],
		depth: 1.6,
		height: 1.15,
		front: .35,
		isFree: true
	},
	Stalls: {
		designs: ["With hay"],
		widths: [2.6, 1.4],
		depth: 2.2,
		height: 1.85,
		front: .6
	},
	"Tack rail": {
		designs: ["Saddles and bridles"],
		widths: [1.7, 1.1],
		depth: .6,
		height: 1.75,
		front: .5
	},
	"Hay heap": {
		designs: ["With a fork"],
		widths: [1.7, 1.2],
		depth: 1,
		height: 1.5,
		front: .45
	},
	"Water trough": {
		designs: ["Stone"],
		widths: [1.7, 1.2],
		depth: .6,
		height: .6,
		front: .5
	},
	Cart: {
		designs: ["With hay", "Empty"],
		widths: [1.45],
		depth: 2.9,
		height: 1.5,
		lower: { Empty: 1.2 },
		front: .35,
		isFree: true
	},
	Straw: {
		designs: ["Strewn", "Rushes"],
		widths: [2.4, 1.7],
		depth: 2.4,
		height: .03,
		front: 0,
		isFlat: true
	},
	"Straw bed": {
		designs: ["Patched"],
		widths: [1, .85],
		depth: 1.85,
		height: .52,
		front: .4,
		sides: .5,
		isOneSided: true
	},
	Bench: {
		designs: ["With a blanket", "With a basket"],
		widths: [1.6, 1.1],
		depth: .42,
		height: .72,
		front: .45
	},
	"Plain table": {
		designs: ["Laid for supper", "Scratched for a game"],
		widths: [1.75],
		depth: .8,
		height: .85,
		front: .36,
		isFree: true
	},
	"Spinning wheel": {
		designs: ["With a stool"],
		widths: [1.35],
		depth: .5,
		height: 1.2,
		front: .4
	},
	"Chained book": {
		designs: ["Open"],
		widths: [.8],
		depth: .58,
		height: 1.32,
		front: .5
	},
	Churns: {
		designs: ["Milk", "Crocks"],
		widths: [1.4, .8],
		depth: .52,
		height: 1,
		front: .4
	},
	Brooms: {
		designs: ["On pegs"],
		widths: [1.2, .7],
		depth: .24,
		height: 1.9,
		front: .36,
		foot: .4
	},
	Herbs: {
		designs: ["Onions and herbs"],
		widths: [1.3, .75],
		depth: .19,
		height: 2,
		front: .36,
		foot: 1.28
	},
	Cloaks: {
		designs: ["On pegs"],
		widths: [1.3, .8],
		depth: .15,
		height: 1.9,
		front: .36,
		foot: .7
	},
	Drawings: {
		designs: ["The house", "The family"],
		widths: [1.1, .55],
		depth: .03,
		height: 1.8,
		front: .36,
		foot: 1.22
	},
	"Lock shelf": {
		designs: ["Locks and a candle"],
		widths: [.8, .6],
		depth: .2,
		height: 1.245,
		front: .4,
		foot: .75
	},
	"Cell bench": {
		designs: ["On chains"],
		widths: [1.7, 1.25],
		depth: .6,
		height: 1,
		front: .4,
		foot: .275
	},
	"Wall chain": {
		designs: ["With a tally", "With a drawing"],
		widths: [.8],
		depth: .07,
		height: 1.75,
		front: .4,
		foot: .78
	},
	"Gaoler table": {
		designs: ["With supper"],
		widths: [1.5, 1.15],
		depth: 1,
		height: .96,
		front: .8
	},
	"Key board": {
		designs: ["Three hooks"],
		widths: [.7],
		depth: .09,
		height: 1.5,
		front: .4,
		foot: 1.34
	},
	"Turned portrait": {
		designs: ["Its face to the wall"],
		widths: [.75],
		depth: .06,
		height: 1.8,
		front: .4,
		foot: .85
	}
};
var FURNITURE_KINDS = Object.keys(MAKINGS);
/** Whether it only lies on the floor, to be walked over. */
var isFlat = (kind) => !!MAKINGS[kind].isFlat;
/** Whether it stands out on the floor. The rest stand with their backs to a wall. */
var isFreeStanding = (kind) => !!MAKINGS[kind].isFree;
function heightOf$2(kind, design) {
	const { height, lower } = MAKINGS[kind];
	return metres(lower?.[design] ?? height);
}
/** The sizes a piece comes in, the largest first. */
function sizesOf(kind, design) {
	const { widths, depth, deeper, front, sides = 0, isOneSided = false } = MAKINGS[kind];
	return widths.map((width) => ({
		width: metres(width),
		depth: metres(deeper?.[design] ?? depth),
		height: heightOf$2(kind, design),
		front: metres(front),
		sides: metres(sides),
		isOneSided
	}));
}
// ../edsaperia/castle/src/castle/machines/liftPlace.ts
/** Whether two cells have a side in common, by their names. */
function areBeside(one, other) {
	const [[a, b], [c, d]] = [one, other].map((cell) => cell.split(":")[1].split(",").map(Number));
	return Math.abs(a - c) === 1 && Math.abs(b - d) === 1;
}
var known$3 = /* @__PURE__ */ new WeakMap();
/** In the first stairwell that has walls to hold its wheel, of a castle whose recipe asks for it. */
function liftPlaceOf(plan) {
	if (plan.recipe.machine !== "lift" && plan.recipe.machine !== "all") return void 0;
	const before = known$3.get(plan.stairwells);
	if (before !== void 0) return before ?? void 0;
	const well = plan.stairwells.find(({ isMagic }) => !isMagic);
	const flights = plan.stairs.filter(({ kind, over }) => kind === "flight" && over?.every((cell) => well?.cells.includes(cell)));
	const besideLanding = (floor, taken) => {
		const landing = well.landings[floor - well.from];
		const steps = new Set(flights.map(taken));
		return well.cells.find((cell) => areBeside(cell, landing) && !steps.has(cell));
	};
	const foot = well && besideLanding(well.from, ({ bottom, over }) => bottom.floor === well.from ? over[0] : void 0);
	const deck = well && besideLanding(well.to, ({ top, over }) => top.floor === well.to ? over.at(-1) : void 0);
	const place = foot && deck ? {
		well,
		shaft: well.cells[4],
		foot,
		deck
	} : null;
	known$3.set(plan.stairwells, place);
	return place ?? void 0;
}
/** Whether a cell is the deck at a lift's head, whose wall is kept for the star clock that drives it: no window, torch or painting is there. */
function isAtLiftHead(plan, floor, cell) {
	const place = liftPlaceOf(plan);
	return place !== void 0 && place.deck === cell && place.well.to === floor;
}
// ../edsaperia/castle/src/paintingFitting.ts
/** A key for a choice, for telling two apart. */
var choiceKey = ({ subject, seed, frame, size, house }) => `${subject} ${seed} ${frame} ${size}${house ? ` ${house.seed}/${house.house}` : ""}`;
// ../edsaperia/castle/src/spitMeasures.ts
/**
* In metres: from the hearth's middle along the wall, up from the floor, and the wheels' radii where their teeth meet. All
* of it is within one side of a cell, which is 3.4 m from corner to corner, with a pier in each that leaves 2.6 m.
*/
var SPIT = {
	wide: 2.6,
	/** With the spit and its irons before it. */
	deep: 1.38,
	/** How far out from the wall the breast stands, with the wheels on it. */
	front: .97,
	/** Its throat, up in the breast. */
	flue: {
		up: 2.1,
		out: .5
	},
	fan: {
		along: -.5,
		up: 2.78,
		radius: .55
	},
	small: {
		radius: .17,
		turn: -.12
	},
	great: {
		radius: .3,
		turn: -.62
	},
	wheel: {
		along: .99,
		up: 1.02,
		radius: .24
	},
	spit: {
		up: 1.02,
		out: 1.24,
		long: 1.9
	},
	lever: {
		along: -1.13,
		up: 1.5,
		long: .6
	},
	/** Its shaft stands on its own wall; the tray's floor is `low` over that of the room, and the bell is over its head in the hall. */
	waiter: {
		wide: 1.2,
		deep: .92,
		out: .46,
		low: .85,
		high: 2.35,
		winder: {
			up: 3.2,
			out: 1.02,
			radius: .13
		},
		bell: 2.72,
		tray: .86
	},
	/** The drums on the great cog, for the chain and for the rope, and how far out from the breast each is. */
	drum: {
		radius: .12,
		chain: .1,
		rope: .2
	}
};
// ../edsaperia/castle/src/castle/lanes.ts
/** Half the width of a lane, 0.64 m in all: the player is 0.5 m wide. */
var LANE = .16;
/** The floor kept clear before a door, or a way with none. */
var BEFORE_WAY = .5;
/** And before bars, to come up to them and look through. */
var BEFORE_GRILLE = .85;
/** How far to each side of a neck its lane goes. */
var THROUGH_NECK = .25;
/** What is kept clear before a mousehole that is used: 1.3 m out of the wall's middle, and 40 cm to each side. */
var BEFORE_HOLE = .65;
var HALF_HOLE = .2;
var middleOf$6 = (from, to) => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
function lanesOf(storeys, room) {
	const { floor } = room;
	const cells = storeys.levelCells(room);
	const own = new Set(cells);
	const doorways = [];
	/** The room's ways, by the cell they are in. */
	const ways = [];
	for (const id of cells) for (const side of storeys.cells.get(id).sides) {
		const stand = storeys.roundFloor(floor, id, side);
		if (stand.kind !== "wall" || !stand.opening) continue;
		const [at, n] = [middleOf$6(side.from, side.to), leftOf$1(direction(side.from, side.to))];
		const isGrille = stand.opening.toLowerCase().endsWith("grille");
		const deep = isGrille ? BEFORE_GRILLE : BEFORE_WAY;
		doorways.push(strip(at, [at[0] + n[0] * deep, at[1] + n[1] * deep], wayThrough(stand.opening, side.length).width / 2 + .03));
		if (!isGrille) ways.push({
			cell: id,
			at
		});
	}
	for (const { at: [x, y], out: [dx, dy], floor: on, room: id } of crawlsOf(storeys).ends) if (on === floor && room.id === id) doorways.push(strip([x, y], [x + dx * BEFORE_HOLE, y + dy * BEFORE_HOLE], HALF_HOLE));
	/** Where one goes on from each cell to another of the room. */
	const next = new Map(cells.map((id) => [id, []]));
	for (const { floor: on, kind, between: [one, other], edge } of storeys.plan.openings) {
		if (on !== floor || kind !== "open" || !own.has(one) || !own.has(other)) continue;
		const at = middleOf$6(...edge);
		next.get(one).push({
			cell: other,
			at
		});
		next.get(other).push({
			cell: one,
			at
		});
	}
	/** The places passed on the shortest way from one cell to each that can be come to, but not between two of them if they are given. */
	const from = (first, shut) => {
		const passed = /* @__PURE__ */ new Map([[first, []]]);
		for (const [here, places] of passed) for (const { cell, at } of next.get(here)) {
			if (passed.has(cell) || shut?.includes(here) && shut.includes(cell)) continue;
			passed.set(cell, [...places, at]);
		}
		return passed;
	};
	const necks = cells.flatMap((id) => next.get(id).filter(({ cell }) => id < cell && !from(id, [id, cell]).has(cell)).map(({ cell, at }) => {
		const [x, y] = direction(storeys.cells.get(id).centre, storeys.cells.get(cell).centre);
		return strip([at[0] - x * THROUGH_NECK, at[1] - y * THROUGH_NECK], [at[0] + x * THROUGH_NECK, at[1] + y * THROUGH_NECK], LANE);
	}));
	const between = [];
	ways.forEach(({ cell, at }, i) => {
		const passed = from(cell);
		for (const other of ways.slice(i + 1)) {
			const places = passed.get(other.cell);
			if (!places) continue;
			const all = [
				at,
				...places,
				other.at
			];
			for (let k = 1; k < all.length; k++) if (Math.hypot(all[k][0] - all[k - 1][0], all[k][1] - all[k - 1][1]) > 1e-6) between.push(strip(all[k - 1], all[k], LANE));
		}
	});
	return {
		doorways,
		necks,
		between
	};
}
// ../edsaperia/castle/src/castle/machines/spitPlace.ts
/** Before each there is floor to stand on, so deep, in grid units. */
var BEFORE = .35;
/** From the front of one to that of the other there is at least so much. */
var APART$3 = .9;
/** Half of what one needs to walk by, 60 cm with a little to spare. */
var WALKED = .34;
/** What a unit nearer to the waiter is worth, against how squarely the hearth faces whoever comes in, from -1 to 1. */
var NEARER = .4;
var known$2 = /* @__PURE__ */ new WeakMap();
var hasSpit = ({ plan: { recipe: { machine } } }) => machine === "spit" || machine === "all";
function spitWallsOf(storeys) {
	if (!hasSpit(storeys)) return void 0;
	const { plan } = storeys;
	if (!known$2.has(plan)) known$2.set(plan, find(storeys));
	return known$2.get(plan);
}
/** The floor under what stands against a wall. */
var footprint = (wall, wide, deep) => ({
	at: into(wall, deep / 2),
	run: wall.inwards,
	long: deep / 2,
	wide: wide / 2
});
var hearthOn = (wall, before = 0) => footprint(wall, metres(SPIT.wide), metres(SPIT.deep) + before);
var waiterOn = (wall, before = 0) => footprint(wall, metres(SPIT.waiter.wide), metres(SPIT.waiter.deep) + before);
var into = ({ middle: [x, y], inwards: [ix, iy] }, deep) => [x + ix * deep, y + iy * deep];
function find(storeys) {
	const { plan } = storeys;
	const kitchen = plan.rooms.find(({ purpose }) => purpose === "kitchen");
	if (!kitchen) return void 0;
	const under = plan.critical?.places?.flatMap((one) => one.given && one.under && one.rooms[0] === kitchen.id ? [one.under] : [])[0];
	const hall = plan.rooms.find(({ id }) => id === under?.room);
	const isPlain = (room, cell, i) => {
		const stand = storeys.standing(room.floor, cell, storeys.cells.get(cell).sides[i]);
		return stand.kind === "wall" && !stand.opening;
	};
	const ways = [kitchen, ...hall ? [hall] : []].map((room) => plan.openings.filter(({ floor, kind, between }) => floor === room.floor && kind !== "open" && between.some((cell) => room.cells.includes(cell))).map(({ edge: [p, q] }) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]));
	const lanes = [kitchen, ...hall ? [hall] : []].map((room) => {
		const { doorways, necks, between } = lanesOf(storeys, room);
		return [
			...doorways,
			...necks,
			...between
		];
	});
	const isClear = (own, room) => lanes[room].every((lane) => !overlaps(lane, own));
	/** The ways that are walked across each room, from door to door through the middles of its cells: off those as well, wherever another wall will do. */
	const walked = [kitchen, ...hall ? [hall] : []].map((room) => walksOf(plan).flatMap((route) => route.flatMap((spot, i) => {
		const next = route[i + 1];
		if (!next || spot.floor !== room.floor || next.floor !== room.floor) return [];
		return [[spot.cell, next.cell], [next.cell, spot.cell]].flatMap(([one, other]) => {
			if (!room.cells.includes(one)) return [];
			const { centre, sides } = storeys.cells.get(one);
			const [side] = sides.filter(({ beyond }) => beyond === other).sort((a, b) => b.length - a.length);
			return side ? [strip([...centre], [(side.from[0] + side.to[0]) / 2, (side.from[1] + side.to[1]) / 2], WALKED)] : [];
		});
	})));
	const isOffWays = (own, room) => walked[room].every((way) => !overlaps(way, own));
	const offWays = (all, isOff) => {
		const off = all.filter(isOff);
		return off.length ? off : all;
	};
	const walls = kitchen.cells.flatMap((cell) => storeys.cells.get(cell).sides.flatMap((side, i) => {
		if (side.length < 1.5 || !isPlain(kitchen, cell, i)) return [];
		const inwards = leftOf$1(direction(side.from, side.to));
		return [{
			room: kitchen,
			cell,
			side: i,
			beyond: side.beyond,
			inwards,
			length: side.length,
			middle: [(side.from[0] + side.to[0]) / 2 + inwards[0] * HALF_WALL, (side.from[1] + side.to[1]) / 2 + inwards[1] * HALF_WALL]
		}];
	}));
	const hearths = offWays(walls.filter((wall) => isClear(hearthOn(wall), 0)), (wall) => isOffWays(hearthOn(wall), 0));
	const waiters = hall ? walls.filter((wall) => under.walls.some(({ cell, beyond }) => cell === wall.cell && beyond === wall.beyond) && isPlain(hall, wall.cell, wall.side) && isClear(waiterOn(wall), 0) && isClear(waiterOn(wall), 1)) : [];
	/** How squarely it faces whoever comes in, on average. */
	const shown = (wall) => ways[0].reduce((sum, way) => {
		const [x, y] = [way[0] - wall.middle[0], way[1] - wall.middle[1]];
		return sum + (x * wall.inwards[0] + y * wall.inwards[1]) / Math.max(.1, Math.hypot(x, y));
	}, 0) / Math.max(1, ways[0].length);
	/** The rope goes from one to the other inside the kitchen. */
	const isJoined = (a, b) => {
		const [from, to] = [into(a, metres(SPIT.front + .2)), into(b, metres(SPIT.waiter.winder.out))];
		return !overlaps(hearthOn(a, BEFORE), waiterOn(b, BEFORE)) && distance(from, to) > APART$3 && Array.from({ length: 21 }, (_, k) => k / 20).every((t) => kitchen.cells.includes(storeys.cellAt(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t) ?? ""));
	};
	const best = offWays(hearths.flatMap((hearth) => waiters.filter((waiter) => waiter !== hearth && isJoined(hearth, waiter)).map((waiter) => ({
		hearth,
		waiter,
		worth: shown(hearth) - NEARER * distance(hearth.middle, waiter.middle)
	}))), ({ waiter }) => isOffWays(waiterOn(waiter), 0) && isOffWays(waiterOn(waiter), 1)).sort((a, b) => b.worth - a.worth)[0];
	if (best) return {
		kitchen,
		hall,
		hearth: best.hearth,
		waiter: best.waiter
	};
	const alone = hearths.sort((a, b) => shown(b) - shown(a))[0];
	return alone && {
		kitchen,
		hearth: alone
	};
}
/** Whether a wall is the hearth's or the waiter's, on a floor: it has no window, and nothing else stands or hangs there. */
function isBySpit(storeys, floor, cell, side) {
	const walls = spitWallsOf(storeys);
	if (!walls) return false;
	const { kitchen, hearth, waiter } = walls;
	const isIt = (wall) => wall?.cell === cell && wall.side === side;
	return isIt(waiter) && (floor === kitchen.floor || floor === kitchen.floor + 1) || isIt(hearth) && floor === kitchen.floor;
}
/** The floor that the hearth and the waiter's shaft take in a room; or with `isBefore`, that with the floor before them, where somebody stands to use them. */
function spitBodiesIn(storeys, room, isBefore = false) {
	const walls = spitWallsOf(storeys);
	if (!walls) return [];
	const { kitchen, hall, hearth, waiter } = walls;
	const more = isBefore ? BEFORE : 0;
	return [...room === kitchen.id ? [hearthOn(hearth, more)] : [], ...waiter && (room === kitchen.id || room === hall?.id) ? [waiterOn(waiter, more)] : []];
}
/** Whether the hearth, the waiter or the rope between them is in a cell: no chandelier hangs there, before what one is to see. */
function isBeforeSpit(storeys, room, cell) {
	const walls = spitWallsOf(storeys);
	if (!walls) return false;
	const { kitchen, hall, hearth, waiter } = walls;
	return room === kitchen.id && (cell === hearth.cell || cell === waiter?.cell) || waiter !== void 0 && room === hall?.id && cell === waiter.cell;
}
/** An iron lantern on its bracket: how far out from the wall it hangs, how high its flame is over the bracket's foot, and how high the whole is. */
var LANTERN = {
	out: .3,
	light: .13,
	high: .36
};
/** How high the feet of the brackets are by the front gate: over the head of whoever goes in. */
var LANTERN_HEIGHT = {
	gatehouse: 1.5,
	porch: 1.6
};
/** A plain gate's are over its great doors, which stand open against the wall, and under the banners. */
var OVER_DOORS = 1.78;
/** Round the front of a gatehouse's towers, from straight out towards the gate between them, in radians. */
var ON_DRUM = .35;
/** Under a vine's lowest arm, beside its trunk, to shine up into its leaves. */
var BY_VINE = {
	aside: .45,
	height: .88
};
/** Beside an open window, clear of its casement, which is folded back; and its flame is so high over the sill. */
var BY_WINDOW = {
	aside: .95,
	up: .75,
	overLedge: .45
};
/** How high its light is over the foot of each kind (below its hook, for a chandelier), and how far out it stands. */
var LIGHT = {
	Chandelier: {
		up: -.5,
		out: 0,
		strength: 1.15,
		reach: 5.5
	},
	"Floor candelabrum": {
		up: .85,
		out: .05,
		strength: .8,
		reach: 4.5
	},
	"Wall torch": {
		up: .34,
		out: .3,
		strength: .75,
		reach: 5
	},
	Lantern: {
		up: LANTERN.light,
		out: LANTERN.out,
		strength: 2,
		reach: 7
	},
	Fireplace: {
		up: .3,
		out: .45,
		strength: 1.3,
		reach: 6
	}
};
/** Torches are fixed this high over the floor: over the player's head where they stand out. */
var TORCH_HEIGHT = .9;
/** Over the mill's water, which stands a unit under the ground, one hangs so high. */
var OVER_WATER = -.05;
/** Rooms that a heist's plan asked for that may have a fireplace. */
var WARM = /* @__PURE__ */ new Set([
	"great hall",
	"games room",
	"bath room"
]);
/** Two torches of one room are at least so far apart: 5 m. */
var TORCHES_APART = 2.5;
/** A doorway with no lamp nearer than this, 5 m, is hard to make out at night, and so is one further than this from the torch that is hung for it. */
var NEAR_DOOR = 2.5;
/** In a spiral stair the torch is on a wall next to the doorway, and so much higher, for the steps go up past it. One by no doorway is so high over the step before its wall as any is over a floor. */
var ON_SPIRAL = {
	near: 1.1,
	up: .25
};
/** By the doorway at the foot of a straight flight, whose first cell rises by 2 m, it is over the middle steps. */
var UP_FLIGHT = .5;
/** Rooms with sky or water over or under them, and the cells of the dungeon, stay as dark as they are. */
var LEFT_DARK = /* @__PURE__ */ new Set(["bridge", "wallWalk"]);
/** From a corner's two walls to the middle of a candelabrum. */
var FROM_WALLS = .24;
/** A fireplace as the player meets it, with its hearth stone. */
var FIREPLACE_BLOCK = {
	width: .86,
	depth: .4,
	height: 1.2
};
var lamp = (kind, room, at, facing, chain = 0) => {
	const { up, out, strength, reach } = LIGHT[kind];
	return {
		kind,
		room,
		at,
		chain,
		facing,
		light: [
			at[0] + Exact.cos(facing) * out,
			at[1] + Exact.sin(facing) * out,
			at[2] + up
		],
		strength,
		reach
	};
};
function placeLamps({ storeys, chance, hasVault, ceilingOver, hasWindow, workRooms, windows, climbTo, ledges = [], plantWall, peeps = [] }) {
	const { plan } = storeys;
	const isByGallery = (room, cell) => plan.walkways.some(({ over, sides }) => over === room.id && sides.some((side) => side.cell === cell));
	/** The plain walls of a cell on a floor, long enough to fix something to. */
	const plainWalls = (floor, cell) => (floor === 1 && storeys.sunken.get(cell.id)?.steps ? [] : cell.sides).flatMap((side, i) => {
		const stand = storeys.standing(floor, cell.id, side);
		return stand.kind === "wall" && !stand.opening && side.length > .99 && !hasWindow(floor, cell.id, i) && !isAtLiftHead(plan, floor, cell.id) ? [side] : [];
	});
	const inwardOf = ({ from, to }) => leftOf$1(direction(from, to));
	const onWall = (kind, room, side, height) => {
		const n = inwardOf(side);
		return lamp(kind, room, [
			(side.from[0] + side.to[0]) / 2 + n[0] * HALF_WALL,
			(side.from[1] + side.to[1]) / 2 + n[1] * HALF_WALL,
			height
		], Exact.atan2(n[1], n[0]));
	};
	const pick = (items, name) => items[Math.floor(chance(name) * items.length)];
	/** A torch every so many cells of a room, on its plain walls. */
	function torches(room, every, floor, over = () => 0) {
		const first = Math.floor(chance(`first torch ${room.id}`) * every);
		return room.cells.flatMap((id, i) => {
			if (i % every !== first % Math.min(every, room.cells.length)) return [];
			const wall = pick(plainWalls(floor, storeys.cells.get(id)), `torch ${room.id} ${id}`);
			return wall ? [onWall("Wall torch", room.id, wall, (floor - 1) * FLOOR$3 + TORCH_HEIGHT + over(id, wall))] : [];
		});
	}
	/** The torch of a spiral stair by no doorway, a floor up: over the middle one of the steps before its wall. */
	const upSpiral = (room, floor) => torches(room, room.cells.length, floor, (id, wall) => {
		if (!plan.stairs.find(({ kind, bottom }) => kind === "spiral" && bottom.floor === floor && bottom.cell === id)) return 0;
		const own = storeys.cells.get(id);
		const { centre } = own;
		const angleOf = ([x, y]) => Exact.atan2(y - centre[1], x - centre[0]);
		const { steps } = spiralSteps(own.cell.outline, centre, landingOf(plan, floor, own));
		const at = angleOf([(wall.from[0] + wall.to[0]) / 2, (wall.from[1] + wall.to[1]) / 2]);
		const off = (angle) => Math.abs(Exact.atan2(Exact.sin(angle - at), Exact.cos(angle - at)));
		const middles = steps.map(({ top, outline: [, middle] }) => ({
			top,
			by: off(angleOf(middle))
		})).sort((a, b) => a.by - b.by);
		return middles[0].by < .2 ? middles[0].top : 0;
	});
	const routes = new Set(walksOf(plan).flatMap((route) => route.map(({ floor, cell }) => `${floor} ${cell}`)));
	/**
	* In a chamber that a route goes through, torches by the way: on the plain walls nearest to where it goes, as many as a
	* corridor there would have. One that has no wall for them has candles, or a chandelier.
	*/
	function byTheWay(room, fires) {
		const cells = room.cells.map((id) => storeys.cells.get(id));
		const walked = cells.filter(({ id }) => routes.has(`${room.floor} ${id}`));
		const way = walked.length ? walked : cells;
		const walls = cells.flatMap((cell) => plainWalls(room.floor, cell)).map((side) => {
			const [x, y] = [(side.from[0] + side.to[0]) / 2, (side.from[1] + side.to[1]) / 2];
			return {
				side,
				at: [x, y],
				far: Math.min(...way.map(({ centre }) => Math.hypot(centre[0] - x, centre[1] - y)))
			};
		}).filter(({ at }) => fires.every((one) => Math.hypot(at[0] - one.at[0], at[1] - one.at[1]) > 1)).sort((a, b) => a.far - b.far);
		const chosen = [];
		for (const one of walls) if (chosen.length < Math.ceil(way.length / 3) && chosen.every(({ at }) => Math.hypot(at[0] - one.at[0], at[1] - one.at[1]) > TORCHES_APART)) chosen.push(one);
		if (chosen.length) return chosen.map(({ side }) => onWall("Wall torch", room.id, side, (room.floor - 1) * FLOOR$3 + TORCH_HEIGHT));
		const candles = candelabra(room, 1);
		return candles.length ? candles : chandeliers(room, 1);
	}
	/** Candelabra in the corners of a room between two plain walls. */
	function candelabra(room, most) {
		return room.cells.flatMap((id) => {
			const cell = storeys.cells.get(id);
			const plain = new Set(plainWalls(room.floor, cell));
			return cell.sides.flatMap((side, i) => {
				const before = cell.sides[(i + cell.sides.length - 1) % cell.sides.length];
				if (!plain.has(side) || !plain.has(before)) return [];
				const { at, from, to } = cornerOf(before.from, side.from, side.to);
				const half = (to - from) / 2;
				if (half < .7 || half > 1.3) return [];
				const out = (HALF_WALL + FROM_WALLS) / Exact.sin(half);
				const facing = from + half;
				return [lamp("Floor candelabrum", room.id, [
					at[0] + Exact.cos(facing) * out,
					at[1] + Exact.sin(facing) * out,
					(room.floor - 1) * FLOOR$3
				], facing)];
			});
		}).map((one, i) => ({
			one,
			by: chance(`candelabrum ${room.id} ${i}`)
		})).sort((a, b) => a.by - b.by).slice(0, most).map(({ one }) => one);
	}
	/** Chandeliers under the middles of some cells, well apart. */
	function chandeliers(room, most, candidates = room.cells.filter((id) => !isUnderChains(storeys, room.id, id) && !isBeforeSpit(storeys, room.id, id))) {
		const chosen = [];
		for (const id of candidates) {
			const cell = storeys.cells.get(id);
			const top = storeys.topFloorOf(room, id);
			const ceiling = ceilingOver(room, top, id) ?? (top - 1) * FLOOR$3 + (hasVault(room) ? 1.77 : 1.86);
			const chain = top > room.floor ? Math.max(1.1, (top - room.floor) * FLOOR$3 - 1.4) : 0;
			const at = [...cell.centre, ceiling - chain];
			if (isByGallery(room, id)) continue;
			if (cell.cell.shape === "joining" || chosen.length >= most || chosen.some((other) => Math.hypot(other.at[0] - at[0], other.at[1] - at[1]) < 3)) continue;
			chosen.push(lamp("Chandelier", room.id, at, chance(`chandelier ${room.id} ${id}`) * Math.PI, chain));
		}
		return chosen;
	}
	function fire(room) {
		const walls = room.cells.flatMap((id) => plainWalls(room.floor, storeys.cells.get(id))).filter(({ length }) => length > 1.5);
		const wall = pick(walls, `fire wall ${room.id}`);
		return wall ? [onWall("Fireplace", room.id, wall, (room.floor - 1) * FLOOR$3)] : [];
	}
	/** In an open stairwell, how high the flight from this floor is in the middle of a cell that it climbs over. */
	const upFlight = (floor, cell) => {
		const over = plan.stairs.find((stair) => stair.kind === "flight" && stair.bottom.floor === floor && stair.over?.includes(cell))?.over;
		return over ? (over.indexOf(cell) + .5) / over.length * FLOOR$3 : 0;
	};
	/** A torch at each landing, and one chandelier down the open middle, half way up. */
	function wellLamps(room) {
		const { cells, landings, from } = plan.stairwells.find((well) => well.cells.includes(room.cells[0]));
		const middle = storeys.cells.get(cells[4]).centre;
		const [ceiling, half] = [(from + room.floorsHigh - 2) * FLOOR$3 + VAULT_TOP - .13, room.floorsHigh * FLOOR$3 / 2];
		const torch = (cells, i, name) => {
			const wall = pick(cells.flatMap((id) => plainWalls(from + i, storeys.cells.get(id)).map((side) => ({
				id,
				side
			}))), `${name} ${room.id} ${i}`);
			return wall ? [onWall("Wall torch", room.id, wall.side, (from + i - 1) * FLOOR$3 + TORCH_HEIGHT + upFlight(from + i, wall.id))] : [];
		};
		const byLandings = landings.flatMap((id, i) => torch([id], i, "torch"));
		if (liftPlaceOf(plan)?.shaft === cells[4]) return [...byLandings, ...landings.flatMap((id, i) => torch(cells.filter((cell) => cell !== id), i, "far torch"))];
		return [lamp("Chandelier", room.id, [...middle, ceiling - half], chance(`chandelier ${room.id}`) * Math.PI, half), ...byLandings];
	}
	/** Where the ways that are walked leave a room by a doorway or an arch. */
	const waysOut = (room) => plan.openings.flatMap(({ floor, between, edge: [p, q] }) => {
		const [own, others] = [0, 1].map((k) => between.filter((cell) => storeys.at(floor, cell) === room === (k === 0)));
		return own.length === 1 && [...own, ...others].every((cell) => routes.has(`${floor} ${cell}`)) ? [{
			at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
			floor,
			cell: own[0]
		}] : [];
	});
	/**
	* With a torch by each doorway that a way goes through and no lamp is near, or a light over it where there is no wall for one, for nobody is to look for the way on in the
	* dark. The rest of the room keeps its dark corners.
	*/
	function withWaysLit(room, own) {
		if (room.openToSky || LEFT_DARK.has(room.kind) || isCell(room)) return own;
		if (own.length && (room.purpose && room.purpose !== "nursery" || workRooms.get(room.id))) return own;
		const ways = waysOut(room);
		if (!ways.length) return own;
		const lamps = [...own];
		const isSpiral = room.kind === "stairTower";
		for (const { at: [x, y], floor, cell } of ways) {
			const isFoot = plan.stairs.some(({ kind, bottom }) => kind === "straight" && bottom.floor === floor && bottom.cell === cell);
			const height = (floor - 1) * FLOOR$3 + TORCH_HEIGHT + (isSpiral ? ON_SPIRAL.up : isFoot ? UP_FLIGHT : 0);
			if (lamps.length >= 6 || lamps.some(({ light }) => Math.hypot(light[0] - x, light[1] - y, light[2] - height) < NEAR_DOOR)) continue;
			const [nearest] = room.cells.flatMap((id) => plainWalls(floor, storeys.cells.get(id)).map((side) => ({
				id,
				side
			}))).map(({ id, side }) => ({
				id,
				side,
				far: Math.hypot((side.from[0] + side.to[0]) / 2 - x, (side.from[1] + side.to[1]) / 2 - y)
			})).filter(({ far }) => far < (isSpiral ? ON_SPIRAL.near : NEAR_DOOR)).sort((a, b) => a.far - b.far);
			if (nearest) lamps.push(onWall("Wall torch", room.id, nearest.side, height + upFlight(floor, nearest.id)));
			else if (room.kind === "chamber" && floor === room.floor) lamps.push(...chandeliers(room, 1, [cell]));
		}
		if (lamps.length || room.kind === "straightStair") return lamps;
		return isSpiral ? upSpiral(room, room.floor + 1) : byTheWay(room, []).slice(0, 1);
	}
	const lampsOf = (room) => {
		const isLit = (share) => chance(`lit ${room.id}`) < share;
		if (room.kind === "chamber" && storeys.dropOf(room) > 0) return [
			...chandeliers(room, 2),
			...fire(room),
			...candelabra(room, 2)
		];
		if (isJail(room)) return [...torches(room, 3, room.floor), ...chandeliers(room, 1)].slice(0, 1);
		if (isCell(room)) return [];
		if (room.purpose === "strongroom") return [...torches(room, 3, room.floor), ...chandeliers(room, 1)].slice(0, 1);
		const lantern = millLantern(storeys, room.id);
		if (lantern) return [
			lamp("Lantern", room.id, lantern.at, lantern.facing),
			...torches(room, 2, room.floor),
			...candelabra(room, 1)
		];
		switch (workRooms.get(room.id)?.use) {
			case "kitchen": return chandeliers(room, 2);
			case "stable": return chandeliers(room, 2);
			case "store room": return [];
		}
		switch (room.kind) {
			case "topRoom": return [...chandeliers(room, 2, room.cells.filter((id) => id !== plan.crown.cell)), ...candelabra(room, 4)];
			case "greatHall": return [
				...chandeliers(room, 4),
				...fire(room),
				...candelabra(room, 1)
			];
			case "crypt": return [...candelabra(room, 2), ...torches(room, 4, room.floor)].slice(0, 4);
			case "cellar":
				if (room.id === plan.wetCellar?.room) return [];
				return torches(room, 3, room.floor).slice(0, 2);
			case "storeRoom": return isLit(.5) ? torches(room, 2, room.floor).slice(0, 1) : [];
			case "gateHall": return [...chandeliers(room, 3), ...torches(room, 5, room.floor)];
			case "destinationRoom":
				if (room.rises) return [...torches(room, 2, room.floor).slice(0, 4), ...torches(room, 4, room.floor + Math.ceil((room.floorsHigh + room.rises) / 2)).slice(0, 2)];
				if (room.purpose && !WARM.has(room.purpose)) return chandeliers(room, 2);
				return [
					...room.cells.length >= 4 ? chandeliers(room, 2) : [],
					...!hasVault(room) || room.cells.length >= 6 ? fire(room) : [],
					...candelabra(room, 2)
				];
			case "corridor": return room.cells.length > 1 || isLit(.4) ? torches(room, 3, room.floor) : [];
			case "cloister": return torches(room, 4, room.floor);
			case "stairTower":
			case "straightStair":
				if (room.id === plan.wetCellar?.stair) return room.cells.flatMap((id, i) => plainWalls(room.floor + 1, storeys.cells.get(id)).slice(0, 1).map((wall) => onWall("Wall torch", room.id, wall, i === 0 ? OVER_WATER : TORCH_HEIGHT)));
				return isLit(.75) ? upSpiral(room, room.floor + 1) : [];
			case "stairwell": return wellLamps(room);
			case "chamber":
				if (isWayThrough(room)) {
					const fires = room.cells.length >= 6 && !hasVault(room) && isLit(.4) ? fire(room) : [];
					return [
						...fires,
						...byTheWay(room, fires),
						...!fires.length && isLit(.6) ? candelabra(room, 1) : []
					];
				}
				if (room.cells.length >= 4 && !hasVault(room) && isLit(.4)) return [...fire(room), ...candelabra(room, 1)];
				return isLit(.6) ? candelabra(room, room.cells.length >= 4 ? 2 : 1) : [];
			case "towerRoom": return isLit(.5) ? candelabra(room, 1) : [];
			default: return [];
		}
	};
	/** A torch either side of a gate. */
	function gateTorches(i) {
		const { edge: [p, q], inward } = plan.gates[i];
		const entrance = entrancesOf(plan)[i];
		const { gatehouse, porch, along: [ax, ay], out } = entrance;
		if (gatehouse) return [-1, 1].map((side) => lamp("Wall torch", null, [...outOfFrame(entrance, side * gatehouse.passage.halfWidth, gatehouse.passage.length / 2), TORCH_HEIGHT], Exact.atan2(-side * ay, -side * ax)));
		if (porch) return [-1, 1].map((side) => lamp("Wall torch", null, [...outOfFrame(entrance, side * 1.08, BACK_FACE), TORCH_HEIGHT], Exact.atan2(out[1], out[0])));
		const along = direction(p, q);
		const middle = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
		return [-1, 1].map((side) => lamp("Wall torch", null, [
			middle[0] + along[0] * side * .8 - inward[0] * (HALF_WALL + .02),
			middle[1] + along[1] * side * .8 - inward[1] * (HALF_WALL + .02),
			TORCH_HEIGHT
		], Exact.atan2(-inward[1], -inward[0])));
	}
	/** A lantern either side of the front gate, on the stone that one comes up to: the towers of its gatehouse, or the buttresses on its porch's corners. */
	function gateLanterns() {
		const entrance = entrancesOf(plan)[0];
		const { gatehouse, porch, out } = entrance;
		const straight = Exact.atan2(out[1], out[0]);
		if (gatehouse) {
			const { aside, out: far, radius } = gatehouse.drums;
			return [-1, 1].map((side) => {
				const turned = straight + side * ON_DRUM;
				const [x, y] = outOfFrame(entrance, side * aside, far);
				return lamp("Lantern", null, [
					x + Exact.cos(turned) * radius,
					y + Exact.sin(turned) * radius,
					LANTERN_HEIGHT.gatehouse
				], turned);
			});
		}
		if (porch) return [-1, 1].map((side) => lamp("Lantern", null, [...outOfFrame(entrance, side * (porch.halfWidth + PORCH_BUTTRESS.aside), porch.depth + PORCH_BUTTRESS.out), LANTERN_HEIGHT.porch], straight));
		return [-1, 1].map((side) => lamp("Lantern", null, [...outOfFrame(entrance, side * .8, HALF_WALL), OVER_DOORS], straight));
	}
	/** A lantern beside the window that a heist's climber comes in by, where there is more wall. */
	function windowLantern() {
		const window = windows.find(({ isOpen }) => isOpen === "climb");
		if (!climbTo || !window) return [];
		const { from, to } = storeys.cells.get(climbTo.cell).sides[climbTo.side];
		const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
		const along = direction(from, to);
		const inwards = leftOf$1(along);
		const up = BY_WINDOW.up + (ledges.some(({ floor, ends }) => floor === climbTo.floor && ends.some(({ cell, side }) => cell === climbTo.cell && side === climbTo.side)) ? BY_WINDOW.overLedge : 0);
		const aside = distance(middle, climbTo.wall.to) > distance(middle, climbTo.wall.from) ? BY_WINDOW.aside : -BY_WINDOW.aside;
		return [lamp("Lantern", null, [
			middle[0] + along[0] * aside - inwards[0] * HALF_WALL,
			middle[1] + along[1] * aside - inwards[1] * HALF_WALL,
			window.foot + up - LANTERN.light
		], Exact.atan2(-inwards[1], -inwards[0]))];
	}
	/** A lantern beside the vine nearest the front gate, for its leaves are lost in the dark otherwise. */
	function plantLantern() {
		if (!plantWall) return [];
		const { from, to } = plantWall;
		const [along, middle] = [direction(from, to), [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]];
		const out = leftOf$1(along);
		const [aside, far] = [Math.min(BY_VINE.aside, distance(from, to) / 2 - .25), HALF_WALL];
		return [lamp("Lantern", null, [
			middle[0] + along[0] * aside + out[0] * far,
			middle[1] + along[1] * aside + out[1] * far,
			BY_VINE.height
		], Exact.atan2(out[1], out[0]))];
	}
	/** The lamps in the open. Where the lanterns leave too few for two torches at every other gate, each has one. */
	function outdoorLamps() {
		if (!plan.gates.length) return windowLantern();
		const front = [
			...gateLanterns(),
			...entrancesOf(plan)[0].kind === "plain" ? [] : gateTorches(0),
			...windowLantern(),
			...plantLantern()
		];
		const others = plan.gates.slice(1).map((_, i) => gateTorches(i + 1));
		const each = front.length + 2 * others.length > 8 ? 1 : 2;
		return [...front, ...others.flatMap((torches) => torches.slice(0, each))];
	}
	/** What stands on the floor of a sunken hall, or is fixed to its walls, goes down with the floor. */
	const sunk = (one, drop) => {
		const down = ([x, y, z]) => [
			x,
			y,
			z - drop
		];
		return drop === 0 || one.kind === "Chandelier" ? one : {
			...one,
			at: down(one.at),
			light: down(one.light)
		};
	};
	const lamps = [...plan.rooms.flatMap((room) => withWaysLit(room, lampsOf(room).slice(0, 6)).map((one) => sunk(one, storeys.dropOf(room)))), ...outdoorLamps()];
	for (const { floor, beyond: { room, cell: id, side: through } } of peeps) {
		if (lamps.some((lamp) => lamp.room === room)) continue;
		const cell = storeys.cells.get(id);
		const facing = inwardOf(cell.sides[through]);
		const [across] = plainWalls(floor, cell).filter((side) => side !== cell.sides[through]).sort((a, b) => dot$1(inwardOf(a), facing) - dot$1(inwardOf(b), facing));
		const [x, y] = cell.centre;
		const near = (other) => Math.hypot(other.centre[0] - x, other.centre[1] - y);
		const elsewhere = (plan.rooms.find(({ id: own }) => own === room)?.cells ?? []).map((other) => storeys.cells.get(other)).filter((other) => other !== cell).sort((a, b) => near(a) - near(b)).map((other) => plainWalls(floor, other).sort((a, b) => toward(b, cell.centre) - toward(a, cell.centre))[0]).find(Boolean);
		const wall = across ?? elsewhere;
		if (wall) lamps.push(onWall("Wall torch", room, wall, (floor - 1) * FLOOR$3 + TORCH_HEIGHT));
		else {
			const own = plan.rooms.find(({ id: one }) => one === room);
			const ceiling = ceilingOver(own, floor, id) ?? (floor - 1) * FLOOR$3 + (hasVault(own) ? 1.77 : 1.86);
			lamps.push(lamp("Chandelier", room, [...cell.centre, ceiling], chance(`chandelier ${room} ${id}`) * Math.PI, 0));
		}
	}
	return lamps;
	/** How much a wall faces a point: its inward way, against the way from the wall to the point. */
	function toward(side, [px, py]) {
		const [nx, ny] = inwardOf(side);
		const [mx, my] = [(side.from[0] + side.to[0]) / 2, (side.from[1] + side.to[1]) / 2];
		return (nx * (px - mx) + ny * (py - my)) / (Math.hypot(px - mx, py - my) || 1);
	}
}
var dot$1 = ([ax, ay], [bx, by]) => ax * bx + ay * by;
// ../edsaperia/castle/src/castle/means.ts
/** What each can afford; `any`, and so free play, goes by nothing here. */
var LIVING = {
	any: { instead: {} },
	poor: {
		instead: {
			"Four-poster bed": "Straw bed",
			"Canopy bed": "Straw bed",
			"Single bed": "Straw bed",
			"Truckle bed": "Straw bed",
			"Day bed": "Bench",
			Wardrobe: "Chest",
			Dresser: "Churns",
			Desk: "Plain table",
			"Console table": "Bench",
			Vanity: "Washstand",
			"Folding screen": "Churns",
			"Chess table": "Plain table",
			"Card table": "Plain table",
			Globe: "Spinning wheel",
			Bookshelf: "Bench",
			Lectern: null,
			"Tall bookcase": "Bench",
			"Bookcase and ladder": null,
			"Reading table": "Plain table",
			"Bottle rack": "Churns"
		},
		purposes: {
			"dressing room": "bedchamber",
			library: "parlour"
		},
		designs: {
			"Pan rack": "Onions and herbs",
			Bath: "Wooden tub",
			Washstand: "Basin and ewer",
			Chest: "Carved"
		},
		yarn: "undyed",
		ware: "humble",
		paintings: [],
		homely: [
			"Brooms",
			"Herbs",
			"Cloaks",
			"Drawings"
		],
		armour: "none",
		hasNoShow: true,
		banners: 0,
		hasNoLibrary: true,
		glass: 2,
		falls: {
			vase: "churn",
			armour: "pails",
			candlestick: "pails"
		}
	},
	plain: {
		instead: {
			"Four-poster bed": "Single bed",
			"Canopy bed": "Single bed",
			"Truckle bed": "Single bed",
			"Day bed": "Bench",
			Wardrobe: "Chest",
			"Console table": "Bench",
			Vanity: "Washstand",
			"Folding screen": null,
			"Chess table": "Plain table",
			"Card table": "Plain table",
			Globe: null
		},
		purposes: { "dressing room": "bedchamber" },
		designs: {
			Bath: "Wooden tub",
			Washstand: "Basin and ewer"
		},
		yarn: "close",
		ware: "plain",
		paintings: ["Devotional"],
		homely: ["Cloaks"],
		armour: "none",
		hasNoShow: true,
		banners: .3,
		rugs: .5,
		glass: 2,
		falls: {
			vase: "candlestick",
			armour: "candlestick"
		}
	},
	comfortable: {
		instead: {
			"Canopy bed": "Single bed",
			Vanity: "Washstand",
			"Folding screen": null,
			Globe: null,
			"Bookcase and ladder": null,
			"Tall bookcase": "Bookshelf",
			"Reading table": "Plain table"
		},
		purposes: { library: "parlour" },
		yarn: "worn",
		paintings: ["Hunt"],
		homely: ["Cloaks"],
		armour: "none",
		banners: .6,
		hasNoLibrary: true,
		glass: 1,
		falls: {
			vase: "churn",
			armour: "pails"
		}
	},
	fine: {
		instead: {},
		armour: "by the gate",
		falls: { armour: "vase" }
	},
	rich: {
		instead: {},
		yarn: "deep"
	},
	richest: {
		instead: {},
		yarn: "deepest"
	}
};
var livingOf = (means) => LIVING[means];
// ../edsaperia/castle/src/castle/chambers.ts
/** The floor of a shaft is this much wider than the shaft. */
var FOOT$1 = .045;
/** Room for the player beside anything: their own half width, and a little to spare. */
var WALK = BODY_RADIUS + .02;
/** Half the width kept clear along a route. */
var ROUTE = .2;
/** Of a square that is to be clear, so much is kept on each side of its middle: a crate is 2.3 m across. */
var CLEAR$4 = .6;
/** The floor kept clear before a fire: its hearth, and room to stand. */
var FIRE = {
	width: .95,
	depth: .8
};
var CANDELABRUM = .14;
/** What is higher than this would stand in the light of a window beside it. */
var LOW$2 = .6;
/** The floor's free places are looked at this far apart. */
var STEP$1 = .09;
var HAIR = .004;
/** Two floors no further apart than this may have a gap between them that the player goes through: twice what is kept clear on each side. */
var GAP = .45;
/** A rectangle by the middle of its back, how far it goes to each side and out from there, and the way it faces. */
var standing = ([x, y], facing, width, depth, from = 0) => {
	const [fx, fy] = [Exact.cos(facing), Exact.sin(facing)];
	return {
		at: [x + fx * (from + depth / 2), y + fy * (from + depth / 2)],
		run: [-fy, fx],
		long: width / 2,
		wide: depth / 2
	};
};
var grown = (one, by) => ({
	...one,
	long: one.long + by,
	wide: one.wide + by
});
/** One room's floor: what is free of it, and what already stands there. */
var RoomFloor = class {
	/** Its area, in square units, between the middles of its walls. */
	area;
	/** The middles of its ways, a step inside. */
	ways = [];
	walls = [];
	windows = [];
	posts = [];
	/** Where nothing may stand, though it can be walked. */
	kept = [];
	bodies = [];
	/** Floor that is used with a piece: none may stand on it, but two pieces may share it. */
	used = [];
	across;
	corner;
	/** 1 where the player can stand, clear of all that stands there so far. */
	free;
	/** Which search last came to each place, and the places it has come to, in order. */
	seen;
	queue;
	search = 0;
	/** The places just inside its ways that are to be walked between. */
	doors = [];
	/** The same for the floor beyond a gap too narrow to be sure of here, as beside an open door's leaf: from a way to the gap. */
	beyond = [];
	/** For each stretch of floor in `used`, the places on it. */
	uses = [];
	/** Round each of its cells, and round those a route goes through in a chamber that is on the way. */
	outlines;
	walked = [];
	taken = 0;
	constructor({ storeys, room, hasWindow, lamps, leaves, isWhole = false, isClear = true }) {
		const level = storeys.levelCells(room);
		const cells = new Set(level);
		this.outlines = level.map((id) => storeys.cells.get(id).sides.map(({ from }) => from));
		const { floor } = room;
		const posts = /* @__PURE__ */ new Map();
		let area = 0;
		for (const id of level) {
			const { sides } = storeys.cells.get(id);
			sides.forEach((side, i) => {
				const { from, to } = side;
				area += (from[0] * to[1] - to[0] * from[1]) / 2;
				const stand = storeys.roundFloor(floor, id, side);
				const isWall = stand.kind !== "clear";
				for (const at of [from, to]) {
					const key = at.map((k) => k.toFixed(3)).join();
					const radius = (isWall ? PIER : COLUMN) + FOOT$1;
					if (!posts.has(key) || posts.get(key).radius < radius) posts.set(key, {
						at,
						radius
					});
				}
				if (!isWall) return;
				this.walls.push(strip(from, to, HALF_WALL));
				if (hasWindow(floor, id, i)) this.windows.push(strip(from, to, HALF_WALL));
				if (stand.kind !== "wall" || !stand.opening) return;
				const [nx, ny] = leftOf$1(direction(from, to));
				const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
				this.ways.push([middle[0] + nx * .32, middle[1] + ny * .32]);
			});
		}
		this.area = area;
		const isSprungFrom = isJail(room) && storeys.plan.recipe.frees !== null;
		if (isWhole || isSprungFrom) this.ways.push(...level.map((id) => [...storeys.cells.get(id).centre]));
		const { doorways, necks, between } = lanesOf(storeys, room);
		this.kept.push(...doorways, ...necks, ...between);
		this.posts = [...posts.values()];
		this.bodies.push(...leaves);
		this.bodies.push(...spitBodiesIn(storeys, room.id));
		this.kept.push(...spitBodiesIn(storeys, room.id, true));
		for (const works of [millWorksIn(storeys, room.id), handWorksIn(storeys, room.id)]) if (works) this.bodies.push({
			at: works.at,
			run: works.inwards,
			long: works.along,
			wide: works.aside
		});
		for (const { kind, room: own, at: [x, y], facing } of lamps) {
			if (own !== room.id) continue;
			if (kind === "Fireplace") {
				this.kept.push(standing([x, y], facing, FIRE.width, FIRE.depth));
				this.bodies.push(standing([x, y], facing, FIREPLACE_BLOCK.width, FIREPLACE_BLOCK.depth));
			}
			if (kind === "Floor candelabrum") this.bodies.push({
				at: [x, y],
				run: [1, 0],
				long: CANDELABRUM,
				wide: CANDELABRUM
			});
		}
		const clear = new Set(isClear ? squaresToClear(storeys.plan).get(room.id) : []);
		for (const id of clear) {
			const cell = storeys.cells.get(id);
			if (!cell || room.floor !== floor) continue;
			const [side] = [...cell.sides].sort((a, b) => b.length - a.length);
			this.kept.push({
				at: [...cell.centre],
				run: direction(side.from, side.to),
				long: CLEAR$4,
				wide: CLEAR$4
			});
			for (const { beyond, from, to } of cell.sides) if (beyond !== void 0 && clear.has(beyond)) this.kept.push(strip([...cell.centre], [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], CLEAR$4));
		}
		for (const route of walksOf(storeys.plan)) {
			for (const { floor: on, cell } of [route[0], route.at(-1)]) if (on === floor && cells.has(cell)) this.kept.push({
				at: [...storeys.cells.get(cell).centre],
				run: [1, 0],
				long: ROUTE,
				wide: ROUTE
			});
			route.forEach((spot, i) => {
				const next = route[i + 1];
				if (!next || spot.floor !== floor || next.floor !== floor) return;
				for (const [one, other] of [[spot.cell, next.cell], [next.cell, spot.cell]]) {
					if (!cells.has(one)) continue;
					const cell = storeys.cells.get(one);
					if (isWayThrough(room)) this.walked.push(cell.sides.map(({ from }) => from));
					const [side] = cell.sides.filter(({ beyond }) => beyond === other).sort((a, b) => b.length - a.length);
					if (side) this.kept.push(strip([...cell.centre], [(side.from[0] + side.to[0]) / 2, (side.from[1] + side.to[1]) / 2], ROUTE));
				}
			});
		}
		if (isSprungFrom) {
			for (const { floor: on, between, edge: [from, to] } of storeys.plan.openings) if (on === floor) {
				for (const id of between) if (cells.has(id)) this.kept.push(strip([...storeys.cells.get(id).centre], [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], ROUTE));
			}
		}
		const corners = [...posts.values()].map(({ at }) => at);
		const [left, right] = [Math.min(...corners.map(([x]) => x)), Math.max(...corners.map(([x]) => x))];
		const [low, high] = [Math.min(...corners.map(([, y]) => y)), Math.max(...corners.map(([, y]) => y))];
		this.across = Math.ceil((right - left) / STEP$1) + 2;
		this.corner = [left - STEP$1, low - STEP$1];
		const count = this.across * (Math.ceil((high - low) / STEP$1) + 2);
		this.free = new Uint8Array(count);
		this.seen = new Int32Array(count);
		this.queue = new Int32Array(count);
		for (let i = 0; i < count; i++) if (this.isInside(this.placeOf(i))) this.free[i] = 1;
		const shut = (body, reach) => {
			for (const i of this.around(body, reach)) this.free[i] = 0;
		};
		for (const body of [...this.walls, ...this.bodies]) shut(body, WALK);
		for (const { at, radius } of this.posts) shut({
			at,
			run: [1, 0],
			long: 0,
			wide: 0
		}, radius + WALK);
		for (const way of this.ways) {
			const door = this.near(way, .25);
			if (door === void 0 || this.doors.includes(door)) continue;
			if (this.doors.length) this.reach(this.doors[0]);
			if (!this.doors.length || this.seen[door] === this.search) this.doors.push(door);
			else this.keepGap(door);
		}
	}
	/** Keeps clear the nearest that a way's own floor comes to the rest, which the last search has seen. If it is not near, there is no way through. */
	keepGap(door) {
		const { search } = this;
		const main = [...this.seen.keys()].filter((i) => this.seen[i] === search).map((i) => ({
			i,
			at: this.placeOf(i)
		}));
		this.reach(door);
		const own = [...this.seen.keys()].filter((i) => this.seen[i] === this.search).map((i) => ({
			i,
			at: this.placeOf(i)
		}));
		let best = {
			far: GAP,
			from: -1,
			gap: -1
		};
		for (const one of main) for (const other of own) {
			const far = Math.hypot(one.at[0] - other.at[0], one.at[1] - other.at[1]);
			if (far < best.far) best = {
				far,
				from: one.i,
				gap: other.i
			};
		}
		if (best.gap < 0) return;
		this.kept.push(strip(this.placeOf(best.from), this.placeOf(best.gap), ROUTE));
		this.doors.push(best.from);
		this.beyond.push({
			door,
			gap: best.gap
		});
	}
	placeOf(i) {
		return [this.corner[0] + i % this.across * STEP$1, this.corner[1] + Math.floor(i / this.across) * STEP$1];
	}
	/** The places within a distance of a rectangle. */
	around(body, reach) {
		const [x, y] = body.at;
		const [px, py] = [0, 1].map((k) => Math.abs(body.run[k]) * body.long + Math.abs(body.run[1 - k]) * body.wide + reach);
		const found = [];
		const [c0, c1] = [Math.max(0, Math.floor((x - px - this.corner[0]) / STEP$1)), Math.min(this.across - 1, Math.ceil((x + px - this.corner[0]) / STEP$1))];
		const [r0, r1] = [Math.max(0, Math.floor((y - py - this.corner[1]) / STEP$1)), Math.min(this.free.length / this.across - 1, Math.ceil((y + py - this.corner[1]) / STEP$1))];
		for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
			const i = r * this.across + c;
			if (this.free[i] && away(body, this.placeOf(i)) < reach) found.push(i);
		}
		return found;
	}
	/** The free places a piece against a wall is used from: before the middle of it, not only by one end. */
	usedFrom(use) {
		return this.around({
			...use,
			long: use.long * .7
		}, HAIR);
	}
	/** Asked of every place on the floor, so it makes no lists. */
	isInside(at, outlines = this.outlines) {
		const x = at[0];
		const y = at[1];
		for (const outline of outlines) {
			let is = false;
			for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
				const a = outline[i];
				const b = outline[j];
				if (a[1] > y !== b[1] > y && x < a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) is = !is;
			}
			if (is) return true;
		}
		return false;
	}
	/** Whether the straight line between two points is within the room, all but the last of it, and as far from the posts between its cells as `clear`. */
	isAllOf(from, to, clear) {
		const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
		for (let on = 0; on < far - clear; on += STEP$1) {
			const at = [from[0] + (to[0] - from[0]) * on / far, from[1] + (to[1] - from[1]) * on / far];
			if (!this.isInside(at) || this.posts.some((post) => Math.hypot(post.at[0] - at[0], post.at[1] - at[1]) < clear * .75)) return false;
		}
		return true;
	}
	/** Marks every free place that can be walked to from one as seen by a new search. */
	reach(from) {
		const { free, seen, queue, across } = this;
		const search = ++this.search;
		let [head, tail] = [0, 1];
		queue[0] = from;
		seen[from] = search;
		while (head < tail) {
			const i = queue[head++];
			for (let k = 0; k < 4; k++) {
				const next = i + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? across : -across);
				if (!free[next] || seen[next] === search) continue;
				seen[next] = search;
				queue[tail++] = next;
			}
		}
	}
	/** The nearest free place to a point, within a distance. */
	near(at, reach) {
		const far = (i) => Math.hypot(this.placeOf(i)[0] - at[0], this.placeOf(i)[1] - at[1]);
		return this.around({
			at,
			run: [1, 0],
			long: 0,
			wide: 0
		}, reach).sort((a, b) => far(a) - far(b))[0];
	}
	/** Whether every way can still be walked to from every other, and to each piece, with one more body on the floor. */
	isWalkedThrough(body, uses, isAllRound) {
		if (!this.doors.length) return false;
		const taken = this.around(body, WALK);
		for (const i of taken) this.free[i] = 0;
		const isOpen = this.free[this.doors[0]] === 1;
		const isWhole = isOpen && this.beyond.every(({ door, gap }) => {
			this.reach(door);
			return this.free[door] === 1 && this.seen[gap] === this.search;
		});
		if (isOpen) this.reach(this.doors[0]);
		for (const i of taken) this.free[i] = 1;
		const isSeen = (i) => this.seen[i] === this.search;
		return isWhole && this.doors.every(isSeen) && this.uses.every((places) => places.some(isSeen)) && uses.every((use) => (isAllRound ? this.around(use, HAIR) : this.usedFrom(use)).some(isSeen));
	}
	/** Whether a piece can stand somewhere, with the floor it is used from. */
	hasRoomFor(body, height, uses, isAllRound = false) {
		const own = grown(body, -.004);
		const touches = (all, by) => {
			for (const one of all) if (overlaps(one, by)) return true;
			return false;
		};
		if (touches(this.kept, own) || touches(this.used, own) || touches(this.bodies, grown(body, .02)) || touches(this.walls, own)) return false;
		for (const { at, radius } of this.posts) if (away(own, at) < radius) return false;
		if (height > LOW$2 && touches(this.windows, grown(body, .12))) return false;
		for (const use of uses) {
			const floor = grown(use, -.015);
			if (touches(this.walls, floor) || touches(this.bodies, floor)) return false;
		}
		if (!this.isInside(body.at) || !cornersOf$1(own).every((at) => this.isInside(at))) return false;
		return this.isWalkedThrough(body, uses, isAllRound);
	}
	keep(body, uses) {
		for (const i of this.around(body, WALK)) this.free[i] = 0;
		this.bodies.push(body);
		this.used.push(...uses);
		this.uses.push(...uses.map((use) => this.usedFrom(use)));
		this.taken += body.long * body.wide * 4;
	}
	/** The share of the floor that furniture stands on. */
	get fullness() {
		return this.taken / this.area;
	}
	/** Stands a piece against a wall, in its middle or as near one end as it goes. */
	against({ side: { from, to, length } }, size, isMiddle) {
		const [d, n] = [direction(from, to), leftOf$1(direction(from, to))];
		const facing = Exact.atan2(n[1], n[0]);
		const most = length / 2 - HALF_WALL - size.width / 2;
		if (most < 0) return void 0;
		const count = Math.ceil(most / .11);
		const steps = Array.from({ length: count * 2 + 1 }, (_, k) => (k % 2 ? 1 : -1) * Math.ceil(k / 2) * most / Math.max(1, count));
		for (const along of isMiddle ? steps : steps.reverse()) {
			const at = [(from[0] + to[0]) / 2 + d[0] * along + n[0] * HALF_WALL, (from[1] + to[1]) / 2 + d[1] * along + n[1] * HALF_WALL];
			const body = standing(at, facing, size.width, size.depth);
			const before = standing(at, facing, size.width, size.front, size.depth);
			const beside = (way) => standing([at[0] + d[0] * way * (size.width + size.sides) / 2, at[1] + d[1] * way * (size.width + size.sides) / 2], facing, size.sides, size.depth * .7, size.depth * .3);
			const uses = (!size.sides ? [[before]] : size.isOneSided ? [[before, beside(1)], [before, beside(-1)]] : [[
				before,
				beside(1),
				beside(-1)
			]]).find((own) => this.hasRoomFor(body, size.height, own));
			if (!uses) continue;
			this.keep(body, uses);
			return {
				at,
				facing
			};
		}
	}
	/**
	* Stands a piece out on the floor, as near the room's middle as it goes, with room to walk all round. In a chamber that
	* is on the way, not in a cell that a route goes through.
	*/
	amid(size, ways) {
		const all = [...this.free.keys()].filter((i) => this.free[i]).map((i) => this.placeOf(i));
		const middle = all.reduce(([x, y], at) => [x + at[0] / all.length, y + at[1] / all.length], [0, 0]);
		const from = all.filter((at, i) => i % 4 === 0 && !this.isInside(at, this.walked)).map((at) => ({
			at,
			far: Math.hypot(at[0] - middle[0], at[1] - middle[1])
		})).sort((a, b) => a.far - b.far);
		for (const { at: [x, y] } of from.slice(0, 120)) for (const facing of ways) {
			const back = [x - Exact.cos(facing) * size.depth / 2, y - Exact.sin(facing) * size.depth / 2];
			const body = standing(back, facing, size.width, size.depth);
			if (!this.hasRoomFor(body, size.height, [grown(body, size.front)], true)) continue;
			this.keep(body, []);
			return {
				at: back,
				facing
			};
		}
	}
};
metres(1.9);
// ../edsaperia/castle/src/castle/wetCellar.ts
/** The river's own height, and just under the cellar's floor. */
var STANDS = {
	high: -BANK.river,
	low: -2.03
};
/** It has run off in so many seconds, and has come in again in so many. */
var TAKES = {
	off: 14,
	in: 9
};
var STANDING_WATER = "standing water";
/** The water, as a part of the mill that the sluice feeds. */
function standingWater({ plan, cells }) {
	const { wetCellar } = plan;
	if (!wetCellar) return [];
	const [room, stair] = [wetCellar.room, wetCellar.stair].map((id) => plan.rooms.find((one) => one.id === id));
	const [x, y] = cells.get(room.cells[0]).centre;
	const [[ax, ay], [bx, by]] = [cells.get(wetCellar.from).centre, cells.get(stair.cells[1]).centre];
	return [{
		id: STANDING_WATER,
		kind: "basin",
		what: STANDING_WATER,
		room: room.id,
		at: {
			x,
			y: STANDS.low,
			z: -y
		},
		to: {
			x: (ax + bx) / 2,
			y: 0,
			z: -(ay + by) / 2
		},
		yaw: 0,
		size: STANDS.high - STANDS.low,
		by: ["sluice"],
		needs: ["water"],
		after: .6,
		rate: 1 / TAKES.in,
		ends: true,
		back: 1 / TAKES.off
	}];
}
// ../edsaperia/castle/src/castle/waysLooks.ts
var LOOKS = [
	"portraits",
	"arms",
	"banners",
	"tapestries"
];
/**
* In a heist's castle of grand rooms (#213), a look for each room and corridor that its ways go through and that is no stop,
* never the same as the one before it or after it on the same floor of any way. They are its rooms of state, and none is a
* spare chamber. Its kitchen, stables and store rooms (`workRooms`) are what they are. Any other castle has none.
*/
function waysLooks(plan, chance, workRooms) {
	const looks = /* @__PURE__ */ new Map();
	if (plan.recipe.roomSizes !== "grand" || !plan.critical) return looks;
	const rooms = new Map(plan.rooms.map((room) => [room.id, room]));
	const stops = new Set(plan.critical.stops.flatMap((stop) => stop.given ? [stop.room] : []));
	const isDressed = (id) => {
		const room = rooms.get(id);
		return room !== void 0 && !stops.has(id) && !workRooms.has(id) && !room.purpose && !room.openToSky && (room.kind === "corridor" || room.kind === "chamber");
	};
	const beside = /* @__PURE__ */ new Map();
	const order = [];
	for (const way of plan.critical.ways) {
		if (!way.given) continue;
		for (const list of [way.rooms, ...way.second?.given ? [way.second.rooms] : []]) list.forEach((id, i) => {
			if (!isDressed(id)) return;
			if (!beside.has(id)) beside.set(id, /* @__PURE__ */ new Set()), order.push(id);
			const next = list[i + 1];
			if (next !== void 0 && isDressed(next) && rooms.get(next).floor === rooms.get(id).floor) {
				beside.get(id).add(next);
				if (!beside.has(next)) beside.set(next, /* @__PURE__ */ new Set()), order.push(next);
				beside.get(next).add(id);
			}
		});
	}
	for (const id of order) {
		const first = Math.floor(chance(`look ${id}`) * LOOKS.length);
		const taken = new Set([...beside.get(id)].flatMap((other) => looks.get(other) ?? []));
		const choices = LOOKS.map((_, i) => LOOKS[(first + i) % LOOKS.length]);
		looks.set(id, choices.find((look) => !taken.has(look)) ?? choices[0]);
	}
	return looks;
}
/** The same, kept for each plan: its floors are told from it too (`floorOf`). */
var kept = /* @__PURE__ */ new WeakMap();
function waysLooksOf(plan, chance, workRooms) {
	let looks = kept.get(plan);
	if (!looks) kept.set(plan, looks = waysLooks(plan, chance, workRooms));
	return looks;
}
// ../edsaperia/castle/src/castle/floorOf.ts
/** A chamber of so many cells or more is nearly as often as not a hall of chequered tiles. */
var HALL = 5;
/** A corridor of a grand castle's way has a floor by its look (#213): boards under the portraits and the tapestries, stone under the arms and the banners. */
var LOOK_FLOORS = {
	portraits: "Plank floor",
	tapestries: "Plank floor",
	arms: "Flagstone floor",
	banners: "Flagstone floor"
};
/** `chance` is the castle's own (chance.ts). A poor house has no coloured tiles, but plain flags in their place (#213). */
function floorOf(room, workRooms, chance, plan) {
	const floor = ownFloorOf(room, workRooms, chance, plan);
	return floor === "Chequered tile floor" && plan.recipe.means === "poor" ? "Flagstone floor" : floor;
}
function ownFloorOf(room, workRooms, chance, plan) {
	if (workRooms.has(room.id)) return "Flagstone floor";
	const look = room.kind === "corridor" ? waysLooksOf(plan, chance, new Set(workRooms.keys())).get(room.id) : void 0;
	if (look) return LOOK_FLOORS[look];
	switch (room.kind) {
		case "topRoom":
		case "greatHall":
		case "gateHall": return "Chequered tile floor";
		case "destinationRoom": return chance(`floor ${room.id}`) < .5 ? "Chequered tile floor" : "Slab floor";
		case "chamber": {
			if (room.floor > 0 && room.cells.length >= HALL && chance(`hall ${room.id}`) < .45) return "Chequered tile floor";
			const by = chance(`floor ${room.id}`);
			return by < (room.cells.length > 2 ? .2 : .6) ? "Plank floor" : by < .85 ? "Slab floor" : "Flagstone floor";
		}
		case "towerRoom": return chance(`floor ${room.id}`) < .65 ? "Plank floor" : "Flagstone floor";
		default: return "Flagstone floor";
	}
}
// ../edsaperia/castle/src/castle/furnish.ts
/** What stands against a wall or hangs on it, facing out from it. */
var AGAINST_WALLS = /* @__PURE__ */ new Set([
	"Tapestry",
	"Bookshelf",
	"Landscape painting",
	"Portrait painting",
	"Altarpiece",
	"Banner",
	"Shield",
	"Weapon",
	"Crossed weapons",
	"Trophy",
	"Weapon rack",
	"Suit of armour",
	"Niche candle",
	"Oil lamp",
	"Carved head",
	"Jug",
	...FURNITURE_KINDS.filter((kind) => !isFreeStanding(kind) && !isFlat(kind))
]);
/** What tells one model from another. */
var modelKey = ({ kind, width, length, version, design, door, railing, arms, isOverDoorway, furniture, painting, house, livery, yarn, ware, breakfasts, isLeft, isPutUp, isSmall, isEmpty, stair }) => `${stair ? `up ${JSON.stringify(stair)} ` : ""}${kind} ${width.toFixed(3)} ${length.toFixed(3)} ${version} ${design ?? ""}${door ? JSON.stringify(door) : ""}${railing ? JSON.stringify(railing) : ""}${arms ? JSON.stringify(arms) : ""}${furniture ? JSON.stringify(furniture) : ""}${painting ? choiceKey(painting) : ""}${house ? ` ${house.seed}/${house.house}` : ""}${livery ? ` in ${livery}` : ""}${yarn ? ` ${yarn}` : ""}${ware ? ` ${ware}` : ""}${breakfasts ? ` for ${breakfasts}` : ""}${isLeft ? " left" : ""}${isPutUp ? " put up" : ""}${isSmall ? " small" : ""}${isEmpty ? " empty" : ""}${isOverDoorway ? " over a doorway" : ""}`;
// ../edsaperia/castle/src/castle/drawnBridges.ts
/** No more bays of timber than this, 10 m; a bay is square, and so long. */
var MOST$1 = 3;
var BAY = 1 + Math.SQRT1_2;
/** Its planks are so far under the edge of the stone, and it is so much narrower than the stone. */
var DECK$1 = {
	under: .01,
	inside: .16
};
/** What holds it down, which is mended by either lever: its chains' drum. */
var WINCH = "winch";
var LEVERS = ["near lever", "far lever"];
metres(1), metres(.1), metres(.5);
/** The lever's post, on the far side: so far aside, so far past the edge, half as thick, and so high. Whoever comes off the rope is within reach of it. */
var POST = {
	aside: .6,
	past: .52,
	half: .055,
	high: metres(1.72)
};
/** Those that a heist's castle has. `isCarried` says whether a vault of the castle's holds a cell up, which nothing can be taken out of. */
function chooseDrawnBridges(storeys, isCarried) {
	const { plan } = storeys;
	if (!plan.critical) return [];
	const roomAt = new Map(plan.rooms.flatMap(({ id, floor, cells }) => cells.map((cell) => [`${floor} ${cell}`, id])));
	return plan.rooms.filter(({ kind, floor }) => kind === "bridge" && floor > 1).flatMap(({ id: room, floor, cells }, n) => {
		const own = new Set(cells);
		const over = cells.flatMap((cell) => {
			const { sides, centre: [cx, cy] } = storeys.cells.get(cell);
			if (sides.length !== 4 || isBuilt(storeys.at(floor - 1, cell)) || isCarried(floor - 1, cell)) return [];
			const ways = plan.openings.filter((way) => way.floor === floor && way.between.includes(cell)).map(({ edge: [[ax, ay], [bx, by]], between }) => ({
				at: [(ax + bx) / 2, (ay + by) / 2],
				beyond: between.find((one) => one !== cell)
			}));
			return ways.flatMap(({ at, beyond }) => ways.filter((other) => Math.hypot(at[0] + other.at[0] - 2 * cx, at[1] + other.at[1] - 2 * cy) < .01 && Math.abs(distance(at, other.at) - BAY) < .01).map((other) => ({
				cell,
				from: at,
				to: other.at,
				before: beyond,
				after: other.beyond
			})));
		});
		let best;
		for (const start of over) {
			const line = [start];
			for (;;) {
				const last = line.at(-1);
				const next = over.find(({ cell, from, to }) => cell === last.after && distance(from, last.to) < .01 && distance([to[0] - from[0], to[1] - from[1]], [last.to[0] - last.from[0], last.to[1] - last.from[1]]) < .01);
				if (!next) break;
				line.push(next);
			}
			const count = line.length;
			const many = count < 3 ? count : Math.min(MOST$1, count - 2);
			const at = count < 3 ? 0 : Math.floor((count - many) / 2);
			if (best && many <= best.cells.length) continue;
			const bays = line.slice(at, at + many);
			const roomOf = (cell) => own.has(cell) ? room : roomAt.get(`${floor} ${cell}`);
			const [nearRoom, farRoom] = [roomOf(bays[0].before), roomOf(bays.at(-1).after)];
			const [near, far] = [bays[0].from, bays.at(-1).to];
			if (nearRoom && farRoom) best = {
				name: `high bridge ${n + 1}`,
				room,
				floor,
				cells: bays.map(({ cell }) => cell),
				near,
				far,
				nearRoom,
				farRoom,
				half: BAY / 2 - DECK$1.inside,
				sides: [asideOf(plan, floor, bays[0].before, near, far), asideOf(plan, floor, bays.at(-1).after, far, near)]
			};
		}
		return best ? [best] : [];
	});
}
/** The side of an end that is further from every way on through the cell beyond it. */
function asideOf(plan, floor, beyond, edge, other) {
	const { way } = overIt({
		near: other,
		far: edge
	});
	const ways = plan.openings.filter((one) => one.floor === floor && one.between.includes(beyond)).map(({ edge: [[ax, ay], [bx, by]] }) => [(ax + bx) / 2, (ay + by) / 2]);
	const room = (side) => Math.min(...ways.filter((to) => distance(to, edge) > .01).map((to) => distanceToSegment(postAt(edge, way, side), edge, to)));
	return room(-1) > room(1) + .01 ? -1 : 1;
}
function distanceToSegment([x, y], [ax, ay], [bx, by]) {
	const [dx, dy] = [bx - ax, by - ay];
	const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
	return Math.hypot(ax + dx * k - x, ay + dy * k - y);
}
/** Whether a cell on a floor is a timber bay of one of them. */
var isTimber = (bridges, floor, cell) => cell !== void 0 && bridges.some((bridge) => bridge.floor === floor && bridge.cells.includes(cell));
/** The way over it, in plan, of length 1, and how long the gap is. */
function overIt({ near, far }) {
	const long = distance(near, far);
	return {
		way: [(far[0] - near[0]) / long, (far[1] - near[1]) / long],
		long
	};
}
var heightOf$1 = ({ floor }) => (floor - 1) * FLOOR$3;
/** `way` is the way off the bridge. */
var postAt = ([x, y], [wx, wy], side) => [x + wx * POST.past - side * wy * POST.aside, y + wy * POST.past + side * wx * POST.aside];
/** What works it, as one of the castle's machines: down, as one finds it without a heist. */
function bridgeWorks(bridge, isIndoors) {
	const { way: [wx, wy], long } = overIt(bridge);
	const y = heightOf$1(bridge);
	const place = ([px, py], on, aside, up) => ({
		x: px + wx * on - wy * aside,
		y: y + up,
		z: -(py + wy * on + wx * aside)
	});
	/** Facing on over it, and back. */
	const [on, back] = [Exact.atan2(wx, -wy), Exact.atan2(-wx, wy)];
	const leaf = (id, at, yaw, after) => ({
		id,
		kind: "works",
		what: "bridge leaf",
		room: null,
		at,
		yaw,
		size: long / 2,
		needs: ["pulling"],
		by: [WINCH],
		after,
		rate: .4,
		ends: true,
		starts: 1,
		back: .7
	});
	const lever = (id, room, edge, out, side) => ({
		id,
		kind: "lever",
		what: "on a post",
		room: isIndoors(room) ? room : null,
		at: place(edge, out * (POST.past + POST.half), out * side * POST.aside, metres(SPIT.lever.up)),
		yaw: out > 0 ? on : back,
		size: metres(SPIT.lever.long),
		needs: ["pulling"],
		by: [WINCH],
		rate: 2.5,
		ends: true
	});
	return {
		name: bridge.name,
		parts: [
			{
				id: WINCH,
				kind: "drum",
				room: null,
				at: place(bridge.near, 0, 0, -.5),
				yaw: on,
				size: .1,
				reach: .3,
				rate: 0
			},
			lever(LEVERS[0], bridge.nearRoom, bridge.near, -1, bridge.sides[0]),
			lever(LEVERS[1], bridge.farRoom, bridge.far, 1, bridge.sides[1]),
			leaf("near leaf", place(bridge.near, 0, 0, 0), back, .3),
			leaf("far leaf", place(bridge.far, 0, 0, 0), on, .7)
		]
	};
}
// ../edsaperia/castle/src/castle/railings.ts
var STYLES = [
	"iron",
	"on a base",
	"alternate"
];
var HAS_RAILINGS = .6;
var middleOf$5 = ([p, q]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
/** Walls between a court and a corridor that are railings instead, for some courts. */
function railedWalls(storeys, chance, isTaken) {
	const { plan } = storeys;
	return plan.rooms.filter(({ kind }) => kind === "courtyard").flatMap((court) => {
		if (chance(`railings ${court.id}`) >= HAS_RAILINGS) return [];
		const style = STYLES[Math.floor(chance(`railings style ${court.id}`) * STYLES.length)];
		return court.cells.flatMap((cell) => storeys.cells.get(cell).sides.flatMap((side, i) => {
			const { beyond, length, from, to } = side;
			const there = storeys.at(1, beyond);
			if (!beyond || length < 1.5 || !isIndoors(there) || there.kind !== "corridor") return [];
			const stand = storeys.standing(1, cell, side);
			if (stand.kind !== "wall" || stand.opening || storeys.opening(1, cell, beyond) || isTaken(1, cell, i)) return [];
			if (storeys.hasSharpEnd(cell, side) || storeys.hasSharpEnd(beyond, side)) return [];
			const n = leftOf$1(direction(from, to));
			const at = middleOf$5([from, to]);
			if (style === "alternate" && Math.round((at[0] * n[1] - at[1] * n[0]) / length) % 2 !== 0) return [];
			return [{
				floor: 1,
				between: [beyond, cell],
				edge: [to, from],
				kind: "railings",
				way: style === "on a base" ? "railingOnBase" : "railing"
			}];
		}));
	});
}
// ../edsaperia/castle/src/castle/doors.ts
/** Where a blind arch is, as a key of its floor, its cell and which of the cell's sides it is in. */
var blindKey = (floor, cell, side) => `${floor} ${cell} ${side}`;
var GREAT_DOORS = {
	kind: "door",
	leaves: 2,
	isGrand: true,
	hasWicket: true
};
var GRAND_DOUBLE = {
	kind: "door",
	leaves: 2,
	isGrand: true,
	hasWicket: false
};
({ ...GRAND_DOUBLE });
var DOUBLE = {
	...GRAND_DOUBLE,
	isGrand: false
};
({ ...DOUBLE });
var IRON_DOUBLE = {
	...DOUBLE,
	kind: "iron gate"
};
({ ...IRON_DOUBLE });
({ ...IRON_DOUBLE });
var GRAND_ROOMS = [
	"gateHall",
	"greatHall",
	"topRoom",
	"destinationRoom"
];
var isGrand$1 = ({ kind }) => GRAND_ROOMS.includes(kind);
var isStair = ({ kind }) => kind === "stairTower" || kind === "straightStair" || kind === "stairwell";
var middleOf$4 = ([p, q]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
var BLIND = {
	corridorEnd: .5,
	destinationRoom: .1,
	gateHall: .12,
	chamber: .025
};
/** Chooses the blind arches. This comes before the windows, which leave their walls alone. */
function chooseBlindWays({ storeys, chance }) {
	const { plan } = storeys;
	const chosen = /* @__PURE__ */ new Map();
	const crawls = crawlsOf(storeys);
	const add = (floor, cell, side, style) => {
		const { length } = storeys.cells.get(cell).sides[side];
		chosen.set(blindKey(floor, cell, side), {
			floor,
			cell,
			side,
			style,
			hole: wayThrough(style.hasWicket ? "gate" : "doorway", length)
		});
	};
	/** The long plain walls of a cell on a floor, with square corners at both ends. */
	const plainWalls = (floor, id) => storeys.cells.get(id).sides.flatMap((side, i) => {
		const stand = storeys.standing(floor, id, side);
		return stand.kind === "wall" && !stand.opening && side.length > 1.5 && !crawls.walls.has(`${floor} ${wallKey$1(side.from, side.to)}`) && !storeys.opening(floor, id, side.beyond) && !storeys.hasSharpEnd(id, side) ? [{
			side,
			i
		}] : [];
	});
	const waysOf = (room) => [...plan.openings, ...plan.gates.map(({ floor, cell, edge }) => ({
		floor,
		kind: "doorway",
		between: [cell, cell],
		edge
	}))].filter(({ floor, kind, between }) => kind !== "open" && floor === room.floor && between.some((cell) => room.cells.includes(cell)));
	for (const room of plan.rooms) {
		if (!isIndoors(room) || isStair(room) || storeys.dropOf(room) > 0) continue;
		if (plan.wetCellar?.room === room.id || room.purpose === "strongroom" || isCell(room)) continue;
		const walls = room.cells.flatMap((cell) => plainWalls(room.floor, cell).map((wall) => ({
			cell,
			...wall
		})));
		if (room.kind === "greatHall") {
			const ways = waysOf(room).map(({ edge }) => middleOf$4(edge));
			const far = walls.map((wall) => ({
				wall,
				by: Math.min(1e400, ...ways.map((way) => distance(way, middleOf$4([wall.side.from, wall.side.to]))))
			})).sort((a, b) => b.by - a.by)[0];
			if (far) add(room.floor, far.wall.cell, far.wall.i, GREAT_DOORS);
			continue;
		}
		if (room.kind === "corridor") {
			for (const { cell, side, i } of walls) {
				const { sides } = storeys.cells.get(cell);
				const [dx, dy] = direction(side.from, side.to);
				if (sides.some((other) => {
					const stand = storeys.standing(room.floor, cell, other);
					const [ox, oy] = direction(other.from, other.to);
					return Math.hypot(ox + dx, oy + dy) < .01 && (stand.kind === "clear" || stand.kind === "wall" && (stand.opening === "arcade" || stand.opening === "narrowArcade"));
				}) && !isRoom(storeys.at(room.floor, side.beyond)) && chance(`blind ${room.id} ${cell} ${i}`) < BLIND.corridorEnd) add(room.floor, cell, i, DOUBLE);
			}
			continue;
		}
		const share = BLIND[room.kind] ?? 0;
		for (const { cell, side, i } of walls) {
			if (isRoom(storeys.at(room.floor, side.beyond)) || chance(`blind ${room.id} ${cell} ${i}`) >= share) continue;
			add(room.floor, cell, i, isGrand$1(room) ? GRAND_DOUBLE : DOUBLE);
			break;
		}
	}
	return chosen;
}
[
	90,
	65,
	50,
	40,
	30,
	20,
	12,
	6,
	0
].map((degrees) => degrees * Math.PI / 180);
/** What a piece takes up in plan, as `hangDoors` counts it. */
function doorFootprint({ at, facing, block }) {
	if (!block) return null;
	const middle = (block.from + block.to) / 2;
	const [fx, fy] = [Exact.cos(facing), Exact.sin(facing)];
	return {
		at: [at[0] + fx * middle, at[1] + fy * middle],
		run: [-fy, fx],
		long: block.width / 2,
		wide: (block.to - block.from) / 2
	};
}
metres(.24), metres(.3), metres(.54);
metres(.07), metres(.025);
metres(.45);
metres(.7);
var HOLED = /* @__PURE__ */ new Set([
	"chamber",
	"destinationRoom",
	"corridor",
	"greatHall",
	"towerRoom"
]);
metres(1.5);
// ../edsaperia/castle/src/castle/crawled.ts
/** As long as the game inside the walls has them (`src/minigames/walls/measures.ts`): 7 to 28 m, with two corners or more where she has to choose. */
var LONG$2 = {
	least: metres(7),
	most: metres(28)
};
var CHOICES$1 = 2;
/** So many walls of a room are looked at for a hole: the longest, and no short one, where the piers at its ends leave nobody space to stand before it. */
var HOLES = 3;
var WIDE$1 = 1.5;
function crawlsInside(plan) {
	const storeys = new Storeys(plan);
	const known = new Map(plan.rooms.map((room) => [room.id, room]));
	const beside = new Set(plan.openings.flatMap(({ floor, between }) => {
		const [a, b] = between.map((cell) => storeys.at(floor, cell));
		return isIndoors(a) && isIndoors(b) ? [`${a.id} ${b.id}`, `${b.id} ${a.id}`] : [];
	}));
	const found = [];
	for (let floor = 1; floor <= storeys.highest; floor++) {
		const walls = hollowWalls(storeys, floor, (cell, side) => {
			const beyond = storeys.at(floor, storeys.cells.get(cell).sides[side].beyond);
			return typeof beyond === "object" && !!beyond.openToSky;
		});
		const ends = /* @__PURE__ */ new Map();
		for (const wall of [...walls.walls.values()].sort((a, b) => b.long - a.long || (a.key < b.key ? -1 : 1))) {
			if (wall.long < WIDE$1) continue;
			for (const { room, cell } of wall.rooms) {
				const own = known.get(room);
				const so = ends.get(room) ?? [];
				if (!own || isCell(own) || own.floor !== floor || own.openToSky || !HOLED.has(own.kind) || so.length >= HOLES) continue;
				ends.set(room, [...so, {
					room,
					cell,
					at: middleOf$3(wall),
					wall: wall.key
				}]);
			}
		}
		const rooms = [...ends.keys()].sort();
		rooms.forEach((room, i) => {
			const goals = rooms.slice(i + 1).filter((other) => !beside.has(`${room} ${other}`)).flatMap((other) => ends.get(other));
			const best = /* @__PURE__ */ new Map();
			for (const end of ends.get(room)) for (const way of waysInside(walls, end, goals, LONG$2.most)) {
				const before = best.get(way.hole.room);
				if (way.long < LONG$2.least || before && before.long <= way.long || choicesOn(walls, [
					end.at,
					...way.corners,
					way.hole.at
				], way.along) < CHOICES$1) continue;
				const up = (floor - 1) * FLOOR$3;
				best.set(way.hole.room, {
					long: way.long,
					passage: {
						id: `crawl ${room} ${way.hole.room}`,
						kind: "crawled",
						called: "the mousehole",
						from: {
							room,
							floor,
							cell: end.cell
						},
						to: {
							room: way.hole.room,
							floor,
							cell: way.hole.cell
						},
						line: [
							end.at,
							...way.corners,
							way.hole.at
						].map(([x, y]) => [
							x,
							y,
							up
						]),
						walls: way.along.map(({ key }) => key)
					}
				});
			}
			for (const { passage } of best.values()) found.push(passage);
		});
	}
	return found;
}
/** How many corners of a way have another wall to go along by mistake: one that would not be told by the same word as the right one, and is not sharply back. */
var choicesOn = ({ at }, points, along) => points.slice(1, -1).filter((corner, i) => {
	const right = nameOf(turnAt(points[i], corner, points[i + 2]));
	return (at.get(pointKey(corner)) ?? []).some((wall) => {
		if (along.includes(wall)) return false;
		const name = nameOf(turnAt(points[i], corner, otherEnd(wall, pointKey(corner))));
		return !name.startsWith("sharp") && name !== right;
	});
}).length;
var crawled = {
	kind: "crawled",
	find: crawlsInside
};
var NONE$1 = {
	ends: [],
	walls: /* @__PURE__ */ new Set()
};
var before = /* @__PURE__ */ new WeakMap();
/** What the castle is dressed for: the ends of those passages that somebody's way goes by, and all the walls they run in (`floor key`), which nothing is to break. */
function crawlsOf(storeys) {
	const { plan } = storeys;
	const own = before.get(plan);
	if (own) return own;
	const taken = new Set((plan.critical?.ways ?? []).flatMap((way) => way.given ? (way.stretches ?? []).map(({ passage }) => passage) : []));
	const passages = (plan.passages ?? []).filter(({ id, walls }) => walls && taken.has(id));
	if (!passages.length) return NONE$1;
	const crawls = {
		walls: new Set(passages.flatMap(({ from: { floor }, walls }) => walls.map((key) => `${floor} ${key}`))),
		ends: passages.flatMap(({ from, to, line, walls }) => [[
			from,
			line[0],
			walls[0]
		], [
			to,
			line[line.length - 1],
			walls[walls.length - 1]
		]].flatMap(([{ room, floor }, [x, y], wall]) => {
			const beyond = hollowWalls(storeys, floor).walls.get(wall)?.rooms.find((one) => one.room === room);
			return beyond ? [{
				room,
				floor,
				wall,
				at: [x, y],
				out: beyond.out
			}] : [];
		}))
	};
	before.set(plan, crawls);
	return crawls;
}
var middleOf$3 = ({ from, to }) => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
// ../edsaperia/castle/src/floorplan/balanced.ts
var NOT_TO$1 = /* @__PURE__ */ new Set([
	"stairTower",
	"straightStair",
	"stairwell",
	"bridge",
	"wallWalk",
	"courtyard",
	"cloister",
	"topRoom"
]);
var LEAST_SIDE$4 = .95;
/** Two units to a storey. */
var FLOOR$1 = 2;
var middleOf$2 = ({ from, to }) => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
/** The way out through a side, of length 1. */
function outOf({ centre }, side) {
	const [x, y] = middleOf$2(side);
	const size = distance(side.from, side.to);
	const out = [(side.to[1] - side.from[1]) / size, -(side.to[0] - side.from[0]) / size];
	return out[0] * (x - centre[0]) + out[1] * (y - centre[1]) < 0 ? [-out[0], -out[1]] : out;
}
/** A ledge is this long: 4.5 to 14 m; its wall is looked at so often; and it is no lower than this floor. */
var ALONG = {
	least: 2.25,
	most: 7,
	step: .2,
	best: 4
};
var LOWEST$2 = 2;
function ledgesAlong(plan) {
	const { cuts } = plan.floors[0];
	const cells = planCellsOf(cuts);
	const at = new Map(plan.rooms.flatMap((room) => Array.from({ length: room.floorsHigh }, (_, i) => room.cells.map((cell) => [`${room.floor + i} ${cell}`, room])).flat()));
	const solid = new Set(plan.floors.flatMap(({ floor, solid: own }) => own.map((cell) => `${floor} ${cell}`)));
	const isAir = (floor, cell) => {
		if (cell === void 0) return true;
		const room = at.get(`${floor} ${cell}`);
		return !solid.has(`${floor} ${cell}`) && (!room || room.openToSky && room.kind !== "wallWalk" && room.kind !== "bridge");
	};
	const walls = [];
	for (const room of plan.rooms) {
		if (room.floor < LOWEST$2 || room.openToSky || NOT_TO$1.has(room.kind)) continue;
		for (const id of room.cells) for (const side of cells.get(id).sides) if (side.length >= LEAST_SIDE$4 && isAir(room.floor, side.beyond) && isAir(room.floor - 1, side.beyond)) walls.push({
			room,
			cell: id,
			middle: middleOf$2(side),
			out: outOf(cells.get(id), side)
		});
	}
	const ledges = [];
	for (const [i, one] of walls.entries()) for (const other of walls.slice(i + 1)) {
		if (other.room === one.room || other.room.floor !== one.room.floor || one.out[0] * other.out[0] + one.out[1] * other.out[1] < .999) continue;
		const [dx, dy] = [other.middle[0] - one.middle[0], other.middle[1] - one.middle[1]];
		const long = Math.hypot(dx, dy);
		if (long < ALONG.least || long > ALONG.most || Math.abs(dx * one.out[0] + dy * one.out[1]) > .02) continue;
		const { floor } = one.room;
		if (!Array.from({ length: Math.ceil(long / ALONG.step) + 1 }, (_, k) => Math.min(1, k * ALONG.step / long)).every((k) => {
			const [x, y] = [one.middle[0] + dx * k, one.middle[1] + dy * k];
			const [within, without] = [-.12, .3].map((by) => cellAt(cuts, cells, x + one.out[0] * by, y + one.out[1] * by));
			return within !== void 0 && !isAir(floor, within) && isAir(floor, without) && isAir(floor - 1, without);
		})) continue;
		const up = (floor - 1) * FLOOR$1;
		const line = [one, other].map(({ middle, out }) => [
			middle[0] + out[0] * .3,
			middle[1] + out[1] * .3,
			up
		]);
		ledges.push({
			id: `ledge ${floor} ${one.cell} ${other.cell}`,
			kind: "balanced",
			called: "the ledge outside",
			from: {
				room: one.room.id,
				floor,
				cell: one.cell
			},
			to: {
				room: other.room.id,
				floor,
				cell: other.cell
			},
			line
		});
	}
	return ledges;
}
/**
* The ledges that go round a door: from one room to the next, which a doorway joins. The best length first, for whoever
* takes one of several. Ledges that only lead elsewhere made Fox's way a shorter one in 4 castles of 20, and there is a door to go
* round on it in nearly every one (docs/WAYS.md).
*/
function ledgesRoundDoors(plan) {
	const roomAt = new Map(plan.rooms.flatMap(({ id, floor, cells }) => cells.map((cell) => [`${floor} ${cell}`, id])));
	const doors = /* @__PURE__ */ new Map();
	for (const opening of plan.openings) {
		const [one, other] = opening.between.map((cell) => roomAt.get(`${opening.floor} ${cell}`));
		if (one === void 0 || other === void 0 || one === other) continue;
		for (const key of [`${one} ${other}`, `${other} ${one}`]) doors.set(key, [...doors.get(key) ?? [], opening]);
	}
	const long = ({ line: [a, b] }) => Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - ALONG.best);
	return ledgesAlong(plan).flatMap((ledge) => {
		const between = doors.get(`${ledge.from.room} ${ledge.to.room}`) ?? [];
		return between.length === 1 && between[0].kind === "doorway" ? [{
			...ledge,
			past: between[0].edge
		}] : [];
	}).sort((a, b) => long(a) - long(b) || (a.id < b.id ? -1 : 1));
}
/** Only the ledges: no beam is built yet, and of the first castles that a heist has none stands where Fox is going (docs/WAYS.md). */
var balanced = {
	kind: "balanced",
	find: ledgesRoundDoors
};
// ../edsaperia/castle/src/floorplan/forced.ts
/** Rooms that nobody is to break in or out of: stairs, what is out of doors, and the crown's own. */
var NOT_INTO = /* @__PURE__ */ new Set([
	"stairTower",
	"straightStair",
	"stairwell",
	"bridge",
	"wallWalk",
	"courtyard",
	"cloister",
	"topRoom"
]);
/** Nor a cell of the dungeon: whoever is locked up there is got out by its door. Nor the strongroom, whose one way in is its door. */
var isShut = (room) => room.openToSky || NOT_INTO.has(room.kind) || isCell(room) || room.purpose === "strongroom";
/** A wall as wide as a doorway's at least: 2 m. */
var LEAST_SIDE$3 = 1;
/** Room to run up to it, and to come through to: 2.5 m straight before it on either side, looked at so often. */
var RUN = {
	long: 1.25,
	step: .25
};
/** By doors and stairs it is this far at least from the one side to the other: 30 m. Anything less and she would walk. */
var ROUND$1 = 15;
/** Two units to a storey. */
var FLOOR = 2;
function weakWalls(plan) {
	const { cuts } = plan.floors[0];
	const cells = planCellsOf(cuts);
	const at = new Map(plan.rooms.flatMap((room) => room.cells.map((cell) => [`${room.floor} ${cell}`, room])));
	const near = waysOnFoot(plan, cells);
	const joined = new Set(plan.openings.flatMap(({ floor, between }) => {
		const [a, b] = between.map((cell) => at.get(`${floor} ${cell}`)?.id);
		return [`${a} ${b}`, `${b} ${a}`];
	}));
	/** Of each two rooms the walls that would do, the widest first. */
	const between = /* @__PURE__ */ new Map();
	for (const a of plan.rooms) {
		if (isShut(a)) continue;
		for (const cell of a.cells) for (const side of cells.get(cell).sides) {
			const b = side.beyond === void 0 ? void 0 : at.get(`${a.floor} ${side.beyond}`);
			if (!b || b.id <= a.id || isShut(b) || joined.has(`${a.id} ${b.id}`) || side.length < LEAST_SIDE$3) continue;
			const middle = [(side.from[0] + side.to[0]) / 2, (side.from[1] + side.to[1]) / 2];
			const size = distance(side.from, side.to);
			const normal = [(side.to[1] - side.from[1]) / size, -(side.to[0] - side.from[0]) / size];
			const { centre } = cells.get(cell);
			const out = normal[0] * (middle[0] - centre[0]) + normal[1] * (middle[1] - centre[1]) < 0 ? [-normal[0], -normal[1]] : normal;
			const isClear = (room, way) => {
				for (let by = RUN.step; by <= RUN.long; by += RUN.step) {
					const there = cellAt(cuts, cells, middle[0] + out[0] * by * way, middle[1] + out[1] * by * way);
					if (there === void 0 || !room.cells.includes(there)) return false;
				}
				return true;
			};
			if (!isClear(a, -1) || !isClear(b, 1)) continue;
			const key = `${a.id} ${b.id}`;
			between.set(key, [...between.get(key) ?? [], {
				a,
				b,
				cells: [cell, side.beyond],
				side,
				at: middle,
				out
			}]);
		}
	}
	const found = [];
	for (const [key, walls] of between) {
		const [{ a, b, cells: [from, to], at: [x, y], out }] = walls.sort((one, other) => other.side.length - one.side.length || (one.cells.join() < other.cells.join() ? -1 : 1));
		const { floor } = a;
		if (near(`${floor} ${from}`, ROUND$1).has(`${floor} ${to}`)) continue;
		const up = (floor - 1) * FLOOR;
		const line = [-RUN.long, RUN.long].map((by) => [
			x + out[0] * by,
			y + out[1] * by,
			up
		]);
		found.push({
			id: `weak wall ${key}`,
			kind: "forced",
			called: "the cracked wall",
			from: {
				room: a.id,
				floor,
				cell: from
			},
			to: {
				room: b.id,
				floor,
				cell: to
			},
			line
		});
	}
	return found;
}
/** Everywhere that is no further than so far on foot from a cell (`floor cell`): through rooms, doors and stairs, and along galleries. */
function waysOnFoot(plan, cells) {
	const joins = /* @__PURE__ */ new Map();
	const join = (a, b, long) => {
		for (const [from, to] of [[a, b], [b, a]]) joins.set(from, [...joins.get(from) ?? [], {
			to,
			long
		}]);
	};
	const apart = (a, b) => distance(cells.get(a).centre, cells.get(b).centre);
	for (const { floor, between: [a, b] } of plan.openings) join(`${floor} ${a}`, `${floor} ${b}`, apart(a, b));
	for (const { bottom, top } of plan.stairs) join(`${bottom.floor} ${bottom.cell}`, `${top.floor} ${top.cell}`, FLOOR + apart(bottom.cell, top.cell));
	for (const { doors } of plan.walkways) doors.forEach(({ floor, between: [a] }, i) => {
		for (const { floor: on, between: [b] } of doors.slice(i + 1)) join(`${floor} ${a}`, `${on} ${b}`, (on === floor ? 0 : FLOOR) + apart(a, b));
	});
	return (from, most) => {
		const known = /* @__PURE__ */ new Map([[from, 0]]);
		const done = /* @__PURE__ */ new Set();
		for (;;) {
			let next;
			for (const [one, long] of known) if (!done.has(one) && long <= most && (next === void 0 || long < known.get(next))) next = one;
			if (next === void 0) return done;
			done.add(next);
			for (const { to, long } of joins.get(next) ?? []) if (known.get(next) + long < (known.get(to) ?? 1e400)) known.set(to, known.get(next) + long);
		}
	};
}
// ../edsaperia/castle/src/floorplan/passages.ts
var PASSAGE_MAKERS = [
	balanced,
	crawled,
	{
		kind: "forced",
		find: weakWalls
	}
];
/** The plan with the passages of the kinds that its heist's ways ask for. */
function withPassages(plan, makers = PASSAGE_MAKERS) {
	const asked = new Set(plan.recipe.criticalRoute?.ways.flatMap(({ kinds = [] }) => kinds) ?? []);
	if (asked.size === 0) return plan;
	return {
		...plan,
		passages: makers.filter(({ kind }) => asked.has(kind)).flatMap((maker) => maker.find(plan))
	};
}
// ../edsaperia/castle/src/floorplan/walls.ts
var LONG_EDGE$1 = 1 + Math.SQRT1_2;
/** From an octagon's middle to its corners. */
var OCTAGON_REACH = Math.hypot(.5, (1 + Math.SQRT2) / 2);
/** How deep the entrance hall is behind a single wall. */
var HALL_DEEP = 3;
/** Towers along a straight stretch of wall are at least this many steps apart. */
var TOWER_SPACING = 4;
/** And on a slanting one, where that is two corners along. */
var CORNER_SPACING = 4;
/** An irregular wall comes in to this share of the way out where the site is narrowest. */
var NARROWEST = .68;
/** This wall can't be built; another try, with other random choices, may be. */
var NoWall = class extends Error {};
/** Whether an octagon tower this far out stands inside the footprint. */
var fits = ({ deep, wide }, radius) => Math.hypot(deep, wide) * LONG_EDGE$1 + OCTAGON_REACH <= radius;
/** The largest curtain walls whose corner towers stand inside the footprint, not far from square. */
function extentsWithin(radius) {
	const near = Array.from({ length: 400 }, (_, i) => ({
		deep: Math.floor(i / 20),
		wide: i % 20
	})).filter((extent) => fits(extent, radius)).filter(({ deep, wide }) => Math.abs(deep - wide) <= 2 && !fits({
		deep: deep + 1,
		wide
	}, radius) && !fits({
		deep,
		wide: wide + 1
	}, radius));
	const area = Math.max(...near.map(({ deep, wide }) => deep * wide));
	return near.filter(({ deep, wide }) => deep * wide >= area * .93);
}
function octagonsWithin(radius, hallHalfWidth) {
	const all = Array.from({ length: 400 }, (_, i) => ({
		deep: 6 + Math.floor(i / 20),
		sum: 6 + Math.floor(i / 20) + i % 20
	})).filter(({ deep, sum }) => sum - deep >= Math.max(hallHalfWidth + 2, .35 * deep) && 2 * deep - sum >= Math.max(3, .4 * deep) && fits({
		deep,
		wide: sum - deep
	}, radius));
	const area = ({ deep, sum }) => (2 * deep + 1) ** 2 - 2 * (2 * deep - sum) * (2 * deep - sum + 1);
	const largest = Math.max(...all.map(area));
	return all.filter((octagon) => area(octagon) >= largest * .93);
}
/** How much longer the slanting sides of a wall are than the straight ones, as a share: measured between corner towers. */
var unevenness = ({ deep, sum }) => (2 * deep - sum) * Math.SQRT2 / (2 * (sum - deep)) - 1;
function makeWalls(request, lattice, rng) {
	return new WallMaker(request, lattice, rng).make();
}
var WallMaker = class {
	request;
	lattice;
	rng;
	images;
	cells;
	/** How deep the inner of two rings is: past the outer one and the bailey. */
	innerRing;
	constructor(request, lattice, rng) {
		this.request = request;
		this.lattice = lattice;
		this.rng = rng;
		this.images = request.motions.map((motion) => imagesOf(lattice, motion));
		this.cells = Array.from({ length: lattice.count }, (_, cell) => cell);
		this.innerRing = request.baileyWidth + 2;
	}
	make() {
		const { lattice, request: { shape, isRound, hallHalfWidth: half, floors, hasFreeWings, hallPastRing } } = this;
		const { a, b } = lattice;
		const isPlain = shape === "square" && !hasFreeWings && !isRound && this.request.motions.every(({ aa }) => aa === 1);
		const inside = this.shapeOf(shape);
		if (hasFreeWings) this.cutCorner(inside);
		const depth = this.depths(inside);
		if (this.request.isEightfold && shape === "concentric" && !hasFreeWings) this.evenRings(depth);
		const furthest = (axis, way) => {
			let steps = 0;
			while (inside[axis === "a" ? lattice.at(way * (steps + 1), 0) : lattice.at(0, way * (steps + 1))]) steps++;
			return steps;
		};
		const [deep, back, wide] = [
			furthest("a", -1),
			furthest("a", 1),
			Math.min(furthest("b", -1), furthest("b", 1))
		];
		const isDouble = shape === "concentric";
		const wallFloors = isDouble ? floors >= 4 ? 2 : 1 : floors >= 5 ? 2 : 1;
		const hallDeep = isDouble ? this.innerRing + hallPastRing : HALL_DEEP;
		const front = this.cells.filter((cell) => Math.abs(b(cell)) <= half && a(cell) >= -deep && a(cell) < (isRound ? half + 1 : -deep + hallDeep));
		const hall = isRound ? this.withImages(front) : front;
		const isHall = new Set(hall);
		const curtain = new Uint8Array(lattice.count);
		const bailey = new Uint8Array(lattice.count);
		for (const cell of this.cells) {
			if (!inside[cell] || isHall.has(cell)) continue;
			if (depth[cell] === 1) curtain[cell] = isDouble ? 1 : wallFloors;
			else if (isDouble && depth[cell] === this.innerRing) curtain[cell] = wallFloors;
			else if (isDouble && depth[cell] < this.innerRing) bailey[cell] = 1;
		}
		const gate = lattice.at(-deep, 0);
		const gates = isRound ? this.withImages([gate]) : [gate];
		const towers = isPlain ? this.squareTowers({
			deep,
			wide
		}) : this.towers(curtain, depth, isHall, isDouble);
		return {
			deep,
			back,
			wide,
			isStraight: shape === "square",
			inside,
			curtain,
			bailey,
			hall,
			gates,
			towers,
			ringInset: isDouble ? this.innerRing - 1 : 0,
			leanTos: isDouble && this.request.baileyWidth > 1 ? this.leanTos(depth, isHall) : [],
			depth
		};
	}
	octagon = null;
	/** In an eightfold castle the inner ring is as even as the outer, and not just the same distance in all round. */
	evenRings(depth) {
		const { lattice: { a, b }, innerRing } = this;
		const { deep, sum } = this.octagon;
		const inset = innerRing - 1;
		const inner = {
			deep: deep - inset,
			sum: Math.min(Math.round((deep - inset) * Math.SQRT2), sum - 4)
		};
		const within = Uint8Array.from(this.cells, (cell) => Math.max(Math.abs(a(cell)), Math.abs(b(cell))) <= inner.deep && Math.abs(a(cell)) + Math.abs(b(cell)) <= inner.sum ? 1 : 0);
		this.depths(within).forEach((steps, cell) => {
			depth[cell] = steps > 0 ? steps + inset : Math.min(depth[cell], inset);
		});
	}
	below(count) {
		return Math.floor(this.rng() * count);
	}
	pick(choices) {
		return choices[this.below(choices.length)];
	}
	withImages(cells) {
		return [...new Set(this.images.flatMap((image) => cells.map((cell) => image[cell])))];
	}
	shapeOf(shape) {
		const { lattice: { a, b }, request: { radius, motions, hallHalfWidth } } = this;
		const where = (holds) => Uint8Array.from(this.cells, (cell) => holds(a(cell), b(cell)) ? 1 : 0);
		if (shape === "irregular") return this.irregular();
		if (shape === "square") {
			const extents = extentsWithin(radius);
			const swaps = motions.some(({ aa }) => aa === 0);
			const even = Math.max(...extents.map(({ deep, wide }) => Math.min(deep, wide)));
			const { deep, wide } = swaps ? {
				deep: even,
				wide: even
			} : this.pick(extents);
			return where((x, y) => Math.abs(x) <= deep && Math.abs(y) <= wide);
		}
		const octagons = octagonsWithin(radius, hallHalfWidth);
		if (octagons.length === 0) throw new NoWall();
		this.octagon = this.request.isEightfold ? octagons.reduce((best, one) => Math.abs(unevenness(one)) < Math.abs(unevenness(best)) ? one : best) : this.pick(octagons);
		const { deep, sum } = this.octagon;
		return where((x, y) => Math.abs(x) <= deep && Math.abs(y) <= deep && Math.abs(x) + Math.abs(y) <= sum);
	}
	/** Every cell that stands inside the site's edge, tidied so that the wall has no thin spurs or nicks. */
	irregular() {
		const { lattice, request: { radius, hallHalfWidth, isRound } } = this;
		const { a, b } = lattice;
		const reach = this.reachOfSite();
		const stands = this.cells.map((cell) => {
			const [x, y] = centreOf(lattice, cell);
			return Math.hypot(x, y) + OCTAGON_REACH <= Math.min(radius, reach(Exact.atan2(y, x)));
		});
		let inside = Uint8Array.from(this.cells, (cell) => this.images.every((image) => image[cell] >= 0 && stands[image[cell]]) ? 1 : 0);
		for (const cell of this.cells) {
			if (inside[cell] || !this.images.every((image) => {
				const [x, y] = centreOf(lattice, image[cell]);
				return Math.hypot(x, y) + OCTAGON_REACH <= radius;
			})) continue;
			if (lattice.neighbours[cell].filter((n) => n >= 0 && inside[n]).length >= 3) inside[cell] = 2;
		}
		inside = inside.map((is) => is ? 1 : 0);
		const columns = Array.from({ length: 2 * hallHalfWidth + 5 }, (_, i) => i - hallHalfWidth - 2);
		const frontOf = (column) => {
			let deep = 0;
			while (inside[lattice.at(-deep - 1, column)]) deep++;
			return deep;
		};
		const deep = Math.min(...columns.map(frontOf));
		if (deep < 7) throw new NoWall("the site is too shallow before the gate");
		const cut = this.cells.filter((cell) => a(cell) < -deep && Math.abs(b(cell)) <= hallHalfWidth + 2);
		for (const cell of isRound || this.images.length > 1 ? this.withImages(cut) : cut) if (cell >= 0) inside[cell] = 0;
		return this.withoutSpurs(inside);
	}
	/** Keeps the cells that are part of some block of 3 × 3, and of those, the ones joined to the middle. */
	withoutSpurs(inside) {
		const { lattice } = this;
		const { a, b, at } = lattice;
		const block = (cell) => Array.from({ length: 9 }, (_, i) => at(a(cell) - 1 + Math.floor(i / 3), b(cell) - 1 + i % 3));
		const kept = new Uint8Array(lattice.count);
		for (const cell of this.cells) {
			const cells = block(cell);
			if (cells.every((one) => one >= 0 && inside[one])) for (const one of cells) kept[one] = 1;
		}
		const joined = new Uint8Array(lattice.count);
		const queue = [at(0, 0)];
		if (!kept[queue[0]]) throw new NoWall("the site has no middle to build on");
		joined[queue[0]] = 1;
		for (const cell of queue) for (const n of lattice.neighbours[cell]) {
			if (n < 0 || !kept[n] || joined[n]) continue;
			joined[n] = 1;
			queue.push(n);
		}
		return joined;
	}
	/** How far the wall may stand out at each angle: as the site's own edge goes, or as one made up here. */
	reachOfSite() {
		const { request: { radius, edge, motions }, rng } = this;
		if (edge && edge.length > 0) {
			const usual = edge.slice().sort((x, y) => x - y)[Math.floor(edge.length * .7)];
			const share = Math.min(1, radius / usual);
			return (angle) => {
				const at = (angle / (2 * Math.PI) + 1) % 1 * edge.length;
				const [one, next] = [edge[Math.floor(at)], edge[(Math.floor(at) + 1) % edge.length]];
				return Math.max(NARROWEST * radius, (one + (next - one) * (at % 1)) * share);
			};
		}
		const waves = [
			2,
			3,
			4,
			5,
			7,
			8
		].map((times) => ({
			times,
			turn: rng() * 2 * Math.PI,
			height: (.6 + .8 * rng()) / Math.sqrt(times)
		}));
		const anglesOf = (angle) => {
			const [x, y] = [Exact.cos(angle), Exact.sin(angle)];
			const [a, b] = [x + y, y - x];
			return motions.map(({ aa, ab, ba, bb }) => {
				const [c, d] = [aa * a + ab * b, ba * a + bb * b];
				return Exact.atan2(c + d, c - d);
			});
		};
		const height = (angle) => anglesOf(angle).reduce((total, one) => total + waves.reduce((sum, wave) => sum + wave.height * Exact.cos(wave.times * one + wave.turn), 0), 0);
		const all = Array.from({ length: 72 }, (_, i) => height(i / 72 * 2 * Math.PI));
		const [low, high] = [Math.min(...all), Math.max(...all)];
		return (angle) => radius * (NARROWEST + .31999999999999995 * Math.min(1, 1.7 * (height(angle) - low) / (high - low)));
	}
	/** Cuts a corner or two off, never so that the outline is still symmetric. */
	cutCorner(inside) {
		const { lattice: { a, b, at }, request: { hallHalfWidth: half } } = this;
		const before = inside.slice();
		for (let attempt = 0; attempt < 20; attempt++) {
			inside.set(before);
			const corners = [
				[1, 1],
				[1, -1],
				[-1, 1],
				[-1, -1]
			].map((corner) => [this.rng(), corner]).sort(([p], [q]) => p - q).map(([, corner]) => corner).slice(0, 1 + this.below(2));
			for (const [sideA, sideB] of corners) {
				const quarter = this.cells.filter((cell) => inside[cell] && a(cell) * sideA > half + 2 && b(cell) * sideB > half + 2);
				if (quarter.length === 0) continue;
				const [mostA, mostB] = [Math.max(...quarter.map((cell) => a(cell) * sideA)), Math.max(...quarter.map((cell) => b(cell) * sideB))];
				const [cutA, cutB] = [2 + this.below(2), 2 + this.below(2)];
				const outer = Math.max(...quarter.map((cell) => a(cell) * sideA + b(cell) * sideB));
				const isCut = outer < mostA + mostB;
				for (const cell of quarter) {
					const [x, y] = [a(cell) * sideA, b(cell) * sideB];
					if (isCut ? x + y > outer - cutA : x > mostA - cutA && y > mostB - cutB) inside[at(a(cell), b(cell))] = 0;
				}
			}
			inside.set(this.withoutSpurs(inside));
			if (this.images.some((image) => this.cells.some((cell) => inside[cell] !== inside[image[cell]]))) return;
		}
		throw new NoWall("no corner to cut off");
	}
	depths(inside) {
		const { lattice: { a, b, at } } = this;
		const depth = new Uint8Array(inside.length);
		const round = (cell) => Array.from({ length: 9 }, (_, i) => at(a(cell) - 1 + Math.floor(i / 3), b(cell) - 1 + i % 3));
		let layer = this.cells.filter((cell) => inside[cell] && round(cell).some((one) => one < 0 || !inside[one]));
		for (let steps = 1; layer.length > 0; steps++) {
			for (const cell of layer) depth[cell] = steps;
			layer = [...new Set(layer.flatMap(round))].filter((cell) => cell >= 0 && inside[cell] && depth[cell] === 0);
		}
		return depth;
	}
	/** Towers at the corners, either side of the gate, and along the sides. */
	squareTowers({ deep, wide }) {
		const { lattice, request: { hallHalfWidth: half } } = this;
		const along = this.below(3) - 1;
		return [
			[-deep, wide],
			[deep, wide],
			[-deep, half + 1],
			[along, wide]
		].flatMap(([a, b]) => [lattice.at(a, -b), lattice.at(a, b)]);
	}
	/** Towers either side of each gate, on every outward corner, and spaced along the straight stretches between. */
	towers(curtain, depth, isHall, isDouble) {
		const { lattice } = this;
		const { neighbours, a, b } = lattice;
		const towers = /* @__PURE__ */ new Set();
		const add = (cell, spacing) => {
			const group = this.withImages([cell]);
			if (group.every((one) => curtain[one] > 0 && neighbours[one].every((n) => !towers.has(n) && !group.includes(n)) && [...towers, ...group].every((other) => other === one || Math.abs(a(one) - a(other)) + Math.abs(b(one) - b(other)) >= spacing))) for (const one of group) towers.add(one);
		};
		const wall = this.cells.filter((cell) => curtain[cell] > 0);
		for (const cell of wall) if (depth[cell] === 1 && neighbours[cell].some((n) => isHall.has(n))) add(cell, 0);
		const outwards = (cell) => neighbours[cell].filter((n) => n < 0 || depth[n] < depth[cell]).length;
		for (const ring of isDouble ? [1, this.innerRing] : [1]) {
			const own = wall.filter((cell) => depth[cell] === ring);
			const isEnd = (cell) => neighbours[cell].some((n) => n >= 0 && depth[n] === ring && outwards(n) === 1);
			const corners = own.filter((cell) => outwards(cell) === 2);
			const isCorner = (cell) => corners.includes(cell) && isEnd(cell);
			for (const cell of corners) if (isEnd(cell)) add(cell, 0);
			if (!this.request.isEightfold) for (const cell of corners) add(cell, CORNER_SPACING);
			if (this.request.isEightfold) this.evenTowers(own, isCorner, add);
			const straight = (this.request.isEightfold ? [] : own).filter((cell) => outwards(cell) === 1).map((cell) => [this.rng(), cell]).sort((x, y) => x[0] - y[0]);
			for (const [, cell] of straight) add(cell, TOWER_SPACING);
		}
		return [...towers];
	}
	/**
	* Two towers on every side of a ring, as far from its corners on the slanting sides as on the straight ones: there the
	* gates' own towers set the distance.
	*/
	evenTowers(own, isCorner, add) {
		const { lattice: { a, b, at }, request: { hallHalfWidth: half } } = this;
		const corner = own.find((cell) => isCorner(cell) && a(cell) > b(cell) && b(cell) > 0);
		if (corner === void 0) return;
		const [deep, side] = [a(corner), b(corner)];
		const fromCorner = side - half - 1;
		add(at(deep, half + 1), 0);
		if (fromCorner > 0) add(at(deep - Math.max(1, Math.round(fromCorner / Math.SQRT2)), side + Math.max(1, Math.round(fromCorner / Math.SQRT2))), 0);
	}
	leanTos(depth, isHall) {
		const { lattice: { neighbours, a, b } } = this;
		const found = [];
		const isClear = (cell) => depth[cell] === 2 && neighbours[cell].some((n) => depth[n] === 1) && !neighbours[cell].some((n) => isHall.has(n));
		const places = this.cells.filter(isClear).flatMap((stair) => neighbours[stair].filter(isClear).map((door) => [
			this.rng(),
			stair,
			door
		])).sort((x, y) => x[0] - y[0]);
		for (const [, stair, door] of places) {
			if (found.length >= Math.max(1, Math.round(4 / this.images.length))) break;
			if (found.flatMap((pair) => this.withImages(pair)).concat(this.withImages([stair]).slice(1)).every((other) => Math.abs(a(stair) - a(other)) + Math.abs(b(stair) - b(other)) >= 6)) found.push([stair, door]);
		}
		return this.images.flatMap((image) => found.map(([stair, door]) => [image[stair], image[door]]));
	}
};
// ../edsaperia/castle/src/floorplan/wings.ts
/**
* Builds up the ranges along the inside of the wall, each side by itself: in a castle whose wings are free, the last
* thing before they are filled. The core is left as it is, and so is the air under a bridge.
*/
function raiseWings(building, walls, core, rng) {
	const { lattice, mainFloors: floors } = building;
	const walk = Math.max(...walls.curtain) + 1;
	const wings = [
		0,
		1,
		2,
		3
	].map(() => ({
		depth: 1 + Math.floor(rng() * 3),
		height: Math.min(floors, Math.max(walk, Math.round(floors * (.25 + .5 * rng()))))
	}));
	for (let cell = 0; cell < lattice.count; cell++) {
		if (!building.inside[cell] || walls.curtain[cell] || walls.bailey[cell] || core.has(cell) || building.spanFrom[cell]) continue;
		const { depth, height } = wings[wallSide(lattice.a(cell), lattice.b(cell))];
		if (walls.depth[cell] > walls.ringInset + 1 + depth) continue;
		let top = height;
		for (let floor = 1; floor <= floors; floor++) {
			const owner = building.owner[floor][cell];
			if (owner >= 0 && building.rooms[owner].kind === "bridge") top = Math.min(top, floor - 2);
		}
		if (top <= building.height[cell]) continue;
		building.height[cell] = top;
		if (building.channel[cell] && building.lowest === 1 && building.owner[1][cell] === -4) building.owner[1][cell] = -1;
	}
}
var ATTEMPTS = 150;
/** After this many dead ends, the topology's rooms are kept small. */
var ROOMY_ATTEMPTS = 2;
var LONG_EDGE = 1 + Math.SQRT1_2;
/** Searches for a corridor that one castle may have before it is refused: about 4 seconds' worth on the build machine. */
var SEARCHES = 2e4;
/** Why a recipe that can be read still has no floor plan. Its message is for the person who asked. */
var NoFloorPlan = class extends Error {};
/**
* Lays a castle out on the sketch grid. The same recipe, seed and options always give the same plan.
*
* It lays the castle out with random choices, and starts again with other choices if it reaches a dead end, or if no
* route passes over another where one can. If it finds nothing in good time it refuses the castle (`NoFloorPlan`).
*/
function createFloorPlan(request, seed, { radius: asked, searches = SEARCHES, edge, keptRoutes, digLast, again = 0 } = {}) {
	const reading = readRecipe(request);
	if (!reading.ok) throw new Error(reading.refusals.join(" "));
	const radius = asked ?? reading.recipe.size;
	if (!(radius >= 14 && radius <= 32)) throw new Error(`The footprint’s radius must be from 14 to 32 units. This one is ${radius}.`);
	if (reading.recipe.criticalRoute) return roundCriticalRoute(reading.recipe, reading.recipe.criticalRoute, seed, {
		radius,
		searches,
		edge,
		digLast,
		again
	});
	const topology = createTopology(reading.recipe, seed);
	const withChapel = reading.recipe.chapel !== "long" || reading.recipe.roomSizes === "usual" || routeSymmetry(reading.recipe) === "fourMirrors" ? null : chapelIn(topology, seed);
	const effort = { left: searches };
	const grandWork = isGrand(reading.recipe) ? 120 : 0;
	try {
		for (let attempt = 0; attempt < ATTEMPTS && effort.left > 0; attempt++) {
			effort.left -= grandWork;
			const plan = tryFloorPlan(reading.recipe, withChapel && (attempt < CHAPEL_ATTEMPTS || attempt % 2 === 0) ? withChapel : topology, seed, {
				radius,
				edge
			}, attempt, effort);
			if (plan && (!canCross(reading.recipe) || findCrossings(plan).length > 0)) return digUnderground(plan, { keptRoutes });
		}
	} catch (error) {
		if (!(error instanceof OutOfEffort)) throw error;
	}
	throw new NoFloorPlan(`No floor plan was found for this recipe with seed ${seed}. Try another seed, or fewer paths or other destination rooms${grandWork > 0 ? ", or fewer great towers, stairwells, arches or times to go down" : ""}.`);
}
/** So many tries with the long chapel, and after that every other one: a castle that has no place for it does without. */
var CHAPEL_ATTEMPTS = 4;
/** A room for it with fewer cells, or only one storey high, is no chapel. */
var SMALLEST_CHAPEL = 6;
/**
* The same castle, with one of its destination rooms to be a chapel, long and tall and with an apse, as a heist's castle
* has when it is asked for one (docs/CRITICAL_ROUTE.md). It is a room beside the paths, with one door if it can be and a
* floor over it, and not on a mirror line. Null if there is none. With a symmetry its images have its shape, but only one is the chapel.
*/
function chapelIn(topology, seed) {
	const { places, connections, paths, floors, mirror, round } = topology;
	const walked = new Set(paths.flat());
	const doors = (id) => connections.filter(({ from, to }) => from === id || to === id).length;
	const isOnLine = (id) => mirror?.[id] === id || (round?.images.filter((image) => image[id] === id).length ?? 0) > 1;
	const beside = places.filter(({ id, kind, floor }) => kind === "destinationRoom" && floor < floors && !walked.has(id) && !isOnLine(id));
	const fewest = Math.min(...beside.map(({ id }) => doors(id)));
	const free = beside.filter(({ id }) => doors(id) === fewest);
	if (free.length === 0 || fewest > 2) return null;
	const { id: chosen } = free[Math.floor(createRng(seed * 6151 + 11)() * free.length)];
	return {
		...topology,
		places: places.map((place) => place.id === chosen ? {
			...place,
			stop: {
				id: "chapel",
				purpose: "chapel"
			}
		} : place)
	};
}
/** So many tries with everything that is asked for, and then after each one that fails so many stops are given up: more and more, for the time it takes. */
var TRIES = 2;
var GIVEN_UP = [
	1,
	2,
	4
];
/** And so many with nothing left but what the plan can't do without. */
var TRIES_OF_MUSTS = 4;
/** The numbers of the tries of one laying out and of the next are so far apart: no try is made twice. */
var APART$2 = 1e3;
/** Stops with rooms on the ground floor, those two storeys high counting for more. */
var MOST_ON_GROUND = 4;
/**
* Lays out a castle round a critical route. What the castle has no place for is given up a stop at a time, the last that
* the plan *would like* first and the *musts* last, so that there is a castle wherever there would be one without.
*/
function roundCriticalRoute(recipe, original, seed, { radius, searches, edge, digLast, again = 0 }) {
	const asked = withWaysIn(original);
	const dropped = /* @__PURE__ */ new Map();
	const floors = /* @__PURE__ */ new Map();
	const drop = (id, why) => dropped.set(id, why);
	const isRound = !["none", "mirror"].includes(routeSymmetry(recipe));
	const most = isRound ? 0 : routeSymmetry(recipe) === "mirror" ? Math.floor(recipe.pathsToTopRoom / 2) : recipe.pathsToTopRoom;
	[...new Set(asked.stops.map(({ who }) => who))].slice(most).forEach((who) => {
		for (const stop of asked.stops) if (stop.who === who && !ENDS$2.has(stop.purpose)) drop(stop.id, isRound ? "A castle that is the same all round its middle has no path of its own for anybody." : `The castle has paths for ${most} of the crew only.`);
	});
	for (const who of new Set(asked.stops.map((stop) => stop.who))) {
		const own = asked.stops.filter((stop) => stop.who === who);
		floorsFor(own, asked.ways, recipe.floors).forEach((floor, i) => floors.set(own[i].id, floor));
	}
	const sizeOf = ({ purpose }) => TALL_STOPS.has(purpose) ? 1.5 : 1;
	asked.stops.filter(({ id, purpose }) => !dropped.has(id) && !FOUND_LATER.has(purpose) && floors.get(id) === 1).sort((x, y) => Number(y.rank === "must") - Number(x.rank === "must")).reduce((full, stop) => {
		if (full + sizeOf(stop) <= MOST_ON_GROUND) return full + sizeOf(stop);
		drop(stop.id, `The ground floor had no space for the ${stop.purpose} with all the rest.`);
		return full;
	}, 0);
	const atMill = new Set((asked.places ?? []).filter(({ is }) => is === "mill").flatMap(({ by }) => by.flatMap((use) => "at" in use ? [use.at] : [])));
	const isInMillsWay = ({ id }) => atMill.size > 0 && !atMill.has(id) && floors.get(id) === 1;
	const effort = { left: searches };
	let spare;
	let places = asked.places ?? [];
	let ways = asked.ways;
	for (let round = 0;; round++) {
		const stops = asked.stops.filter(({ id }) => !dropped.has(id));
		const leastFirst = [...stops].reverse().filter(({ purpose }) => !FOUND_LATER.has(purpose)).sort((x, y) => Number(x.rank === "must") - Number(y.rank === "must") || Number(isInMillsWay(y)) - Number(isInMillsWay(x)));
		if (leastFirst.length === 0) break;
		const left = new Set(stops.map(({ id }) => id));
		const own = {
			...recipe,
			criticalRoute: {
				stops,
				ways: ways.filter(({ from, to }) => left.has(from) && left.has(to)),
				...places.length ? { places: places.filter(({ by }) => by.every((use) => "at" in use ? left.has(use.at) : left.has(use.from) && left.has(use.to))) } : {}
			}
		};
		const topology = createTopology(own, seed);
		try {
			for (let attempt = 0; attempt < (spare ? TRIES_OF_MUSTS : round === 0 ? TRIES : leastFirst[0].rank === "must" ? TRIES_OF_MUSTS : 1) && effort.left > 0; attempt++) {
				const plan = tryFloorPlan(own, topology, seed, {
					radius,
					edge
				}, attempt + round * TRIES_OF_MUSTS + again * APART$2, effort);
				if (!plan || canCross(recipe) && findCrossings(plan).length === 0) continue;
				const answered = withAnswer(digUnderground(plan, { keptRoutes: plan.routes.map((_, i) => i) }), topology);
				if (!answered.critical.stops.some(({ given, asked: { id, rank, wayIn } }) => !given && rank === "must" && wayIn !== "underneath" && !dropped.has(id))) return answered;
				spare ??= answered;
			}
		} catch (error) {
			if (!(error instanceof OutOfEffort)) throw error;
		}
		if (ways.some(({ hasBridge }) => hasBridge)) {
			ways = ways.map(({ hasBridge: _, ...way }) => way);
			[spare, round, effort.left] = [
				void 0,
				-1,
				searches
			];
			continue;
		}
		if (places.some(({ rank }) => rank !== "must")) {
			places = places.filter(({ rank }) => rank === "must");
			[spare, round, effort.left] = [
				void 0,
				-1,
				searches
			];
			continue;
		}
		if (spare) return spare;
		if (effort.left <= 0) break;
		for (const { id, purpose } of leastFirst.filter(({ rank }) => rank === leastFirst[0].rank).slice(0, GIVEN_UP[Math.min(round, GIVEN_UP.length - 1)])) drop(id, `The castle had no space for the ${purpose} with all the rest.`);
	}
	for (const { id, purpose } of asked.stops) if (!FOUND_LATER.has(purpose) && !dropped.has(id)) drop(id, "There was no castle with all of it.");
	return withAnswer(createFloorPlan({
		...recipe,
		criticalRoute: null
	}, seed, {
		radius,
		searches,
		edge
	}), createTopology({
		...recipe,
		criticalRoute: null
	}, seed));
	function withAnswer(dug, topology) {
		const plan = withStrongroom({
			...asked.dungeon || asked.stops.some(({ purpose }) => purpose === "dungeon") ? withDungeon(dug, recipe.keptIn === "own room") : dug,
			recipe
		});
		const answerFor = (one) => {
			const critical = answerCritical(one, asked, topology, dropped);
			return {
				...critical,
				stops: critical.stops.map((stop, i) => ({
					...stop,
					asked: original.stops[i]
				}))
			};
		};
		const answered = {
			...plan,
			critical: answerFor(plan)
		};
		const whole = recipe.climbingTower !== "none" ? withClimbingTower(answered) : answered;
		const { passages } = withPassages(whole);
		if (!passages) return dig(whole, whole);
		const answerBy = (own) => answerFor({
			...plan,
			passages: own
		});
		const passed = {
			...whole,
			passages,
			critical: answerBy(passages)
		};
		return dig(passed, withWalledUp(passed, answerBy));
		/** What is dug last. It moves nothing, so all is as it was answered, but where the heist goes down there itself. */
		function dig(before, finished) {
			if (!digLast) return finished;
			if (!asked.stops.some(({ purpose }) => purpose === "strongroom")) return digLast(finished);
			const dug = digLast(before);
			if (dug === before) return finished;
			const answerDug = (own) => answerFor({
				...dug,
				passages: own
			});
			return withWalledUp({
				...dug,
				critical: answerDug(dug.passages ?? [])
			}, answerDug);
		}
	}
}
/** Stops that every castle has, and those that are found on a finished one. */
var ENDS$2 = /* @__PURE__ */ new Set(["gate hall", "crown room"]);
var FOUND_LATER = /* @__PURE__ */ new Set([
	...ENDS$2,
	"court",
	"way",
	"wall-walk",
	"cellar",
	"dungeon",
	"cloister",
	"strongroom"
]);
/**
* Whether one route can pass over another. It takes two routes and a floor between the first and the last. A route
* that crosses a mirror line meets its own image there, so each keeps to its own side of every line. There must then be
* two in the same part of the castle, not counting one along the line. With turns alone there are no such lines, and a
* route can pass over its own image.
*/
function canCross(recipe) {
	const { pathsToTopRoom: paths, floors } = recipe;
	const symmetry = routeSymmetry(recipe);
	if (floors < 3) return false;
	if (symmetry === "mirror") return paths >= 4;
	return MOTIONS[symmetry].some(isMirror) ? sectorPaths(symmetry, paths).free >= 2 : paths >= 2;
}
/** One attempt, or null at a dead end. */
function tryFloorPlan(recipe, topology, seed, { radius = recipe.size, edge }, attempt, effort = { left: 1e400 }) {
	const rng = createRng(seed * 7919 + attempt * 104729 + 1);
	const lattice = makeLattice(Math.ceil(radius / LONG_EDGE) + 1);
	const { symmetry, symmetryDegree: degree, curtainWall: shape, floors } = recipe;
	const isRound = topology.round !== void 0;
	const motions = MOTIONS[symmetry];
	const isEven = symmetry === "eightfold" || recipe.scales > 1;
	const hasFreeWings = symmetry !== "none" && (degree === "routes" || degree === "core");
	try {
		const walls = makeWalls({
			shape,
			motions: isEven ? MOTIONS.fourMirrors : motions,
			isEightfold: isEven,
			isRound,
			radius,
			floors,
			edge,
			hasFreeWings: symmetry !== "none" && degree === "core" && recipe.scales < 2,
			hallHalfWidth: isRound ? 1 : hallHalfWidth(topology.paths.length),
			hallPastRing: topology.paths.length >= 5 ? 3 : 2,
			baileyWidth: topology.paths.length >= 7 ? 1 : 2
		}, lattice, rng);
		const channel = channelFor(recipe, seed, isRound);
		const request = {
			topology,
			lattice,
			walls,
			channel,
			hasFreeWings,
			cramped: attempt >= ROOMY_ATTEMPTS,
			effort,
			rng,
			grand: recipe
		};
		const layout = isRound ? layOutRound(request, symmetry) : layOut(request);
		let { building } = layout;
		const topRoom = () => building.rooms.find(({ kind }) => kind === "topRoom").cells;
		const isHalf = topology.mirror !== null;
		const closed = new Set(topology.places.flatMap(({ id, stop }) => stop ? imagesOfPlace(topology, id) : []));
		const onWall = topology.crew?.find(({ isOverWall }) => isOverWall);
		const fromWall = onWall && new Set(topology.paths[onWall.path].slice(1, -1));
		const fillWhole = () => {
			const filling = {
				topRoom: topRoom(),
				sizes: recipe.roomSizes,
				besides: recipe.criticalRoute && recipe.roomSizes === "grand" ? "large" : recipe.roomSizes,
				isHalf: building === layout.building && isHalf,
				keepsCorridors: hasFreeWings,
				closed,
				fromWall
			};
			const undo = building.remember();
			for (let left = isGrand(recipe) ? FILLINGS : 1; left > 0; left--) try {
				fillIn(building, filling, rng);
				break;
			} catch (error) {
				if (!(error instanceof DeadEnd) || left === 1) throw error;
				undo();
			}
			if (isHalf && building === layout.building) building = unfold(building, walls, topology.mirror);
		};
		/** What is to be the same on every side: not where the wall itself differs. */
		let core = /* @__PURE__ */ new Set();
		if (hasFreeWings) {
			if (isHalf) building = unfold(building, walls, topology.mirror);
			const ofTowers = new Set(building.towers.flatMap(({ cells }) => cells));
			if (degree === "core") core = new Set([...layout.core].filter((cell) => walls.inside[cell] === 1 && building.blocked[cell] === 0 && !ofTowers.has(cell)));
			if (degree === "core") fillIn(building, {
				topRoom: topRoom(),
				sizes: recipe.roomSizes,
				within: core,
				closed
			}, rng);
			else if (recipe.roomSizes !== "usual") layRoomsOnRoutes(building, recipe.roomSizes, rng);
			building.endSymmetry();
			building.blocked.fill(0);
			raiseWings(building, walls, core, rng);
		}
		fillWhole();
		const isSymmetric = symmetry !== "none" && degree !== "outline";
		if (isSymmetric && degree === "nearly") vary(building, motions, rng, recipe.roomSizes === "usual" ? 0 : 2);
		if (isSymmetric && degree !== "routes") checkSymmetry(building, motions, degree === "core" ? [...core] : range(lattice.count));
		checkGrand(building);
		return addWalkways(new Writer(recipe, topology, seed, radius, lattice, walls, building, layout.crown, [...core], layout.scaledKeep, channel).write(), overlooks(topology));
	} catch (error) {
		if (error instanceof DeadEnd || error instanceof NoWall || error instanceof NoSpace) return null;
		throw error;
	}
}
/** Whether a recipe asks for anything grand. */
var isGrand = ({ greatTowers, stairwells, descents, greatArches, roomSizes, scales }) => greatTowers + stairwells + descents + greatArches > 0 || roomSizes !== "usual" || scales > 1;
/** How often a castle with grand things is filled again if some room of its own can't be reached, before its routes are given up. */
var FILLINGS = 4;
var range = (count) => Array.from({ length: count }, (_, i) => i);
/** Makes sure that filling the castle has left its arches with rooms on them and air beneath, and its towers their full height. */
function checkGrand(building) {
	const { owner, rooms } = building;
	for (const { cells, from, to } of building.arches) {
		const carried = new Set(range(to - from + 1).flatMap((i) => cells.map((cell) => owner[from + i][cell])));
		if (cells.some((cell) => owner[from][cell] < 0) || carried.size < 2) throw new DeadEnd("a great arch does not carry rooms");
		if (from > 2 && cells.some((cell) => owner[from - 1][cell] !== -4)) throw new DeadEnd("the space under a great arch is filled");
	}
	for (const { cells, from, to } of building.towers) for (let floor = from; floor <= to; floor++) if (!cells.some((cell) => owner[floor][cell] >= 0 && rooms[owner[floor][cell]].floor <= floor)) throw new DeadEnd("a great tower has lost a storey");
}
/** Makes sure that each of these cells has the same kind of thing on it as its images do, on every floor. */
function checkSymmetry(building, motions, cells) {
	const images = motions.slice(1).map((motion) => imagesOf(building.lattice, motion));
	for (const owners of building.owner.slice(1)) {
		const kindOn = (cell) => owners[cell] < 0 ? owners[cell] : building.rooms[owners[cell]].kind;
		if (cells.some((cell) => images.some((image) => kindOn(cell) !== kindOn(image[cell])))) throw new DeadEnd("a wing has spoilt the symmetry of the core");
	}
}
var OPEN_KINDS = /* @__PURE__ */ new Set([
	"courtyard",
	"wallWalk",
	"bridge"
]);
var PASSAGES$1 = /* @__PURE__ */ new Set([
	"corridor",
	"bridge",
	"wallWalk"
]);
/** Writes a finished building out as a floor plan. */
var Writer = class {
	recipe;
	topology;
	seed;
	radius;
	lattice;
	walls;
	building;
	crown;
	core;
	scaledKeep;
	channel;
	constructor(recipe, topology, seed, radius, lattice, walls, building, crown, core, scaledKeep, channel) {
		this.recipe = recipe;
		this.topology = topology;
		this.seed = seed;
		this.radius = radius;
		this.lattice = lattice;
		this.walls = walls;
		this.building = building;
		this.crown = crown;
		this.core = core;
		this.scaledKeep = scaledKeep;
		this.channel = channel;
	}
	write() {
		const { building, lattice, recipe: { symmetry, symmetryDegree }, crown } = this;
		const { octagons } = building;
		const id = (cell) => cellId(lattice, cell);
		const counts = /* @__PURE__ */ new Map();
		const rooms = [];
		const purposes = new Map(this.topology.places.flatMap((one) => one.stop ? [[one.id, one.stop.purpose]] : []));
		/** Each draft room's id. */
		const halls = new Set(this.topology.places.flatMap(({ id, stop }) => stop?.is === "great hall" || stop?.is === "hall over water" ? [id] : []));
		const towers = new Set(this.topology.places.flatMap(({ id, stop }) => stop?.is === "great tower" ? [id] : []));
		const names = building.rooms.map(({ kind: drafted, floor, floorsHigh, cells, place, connection }) => {
			if (cells.length === 0) return "";
			const kind = drafted === "destinationRoom" && place !== null && halls.has(place) && floorsHigh > 1 ? "greatHall" : drafted;
			counts.set(kind, (counts.get(kind) ?? 0) + 1);
			const name = `${kind}-${counts.get(kind)}`;
			const asked = place === null ? void 0 : purposes.get(place);
			const purpose = !this.topology.crew && asked === "chapel" && (cells.length < SMALLEST_CHAPEL || floorsHigh < 2) ? void 0 : asked;
			rooms.push({
				id: name,
				kind,
				floor,
				floorsHigh,
				openToSky: OPEN_KINDS.has(kind),
				cells: cells.map(id),
				place,
				connection,
				...purpose ? { purpose } : {},
				...place !== null && towers.has(place) && floorsHigh > 1 && floor + floorsHigh - 1 === building.mainFloors ? { rises: this.recipe.towerRise } : {}
			});
			return name;
		});
		const openings = building.openings.map(({ floor, one, other }) => {
			const [a, b] = [building.owner[floor][one], building.owner[floor][other]];
			return {
				floor,
				kind: a === b ? "open" : PASSAGES$1.has(building.rooms[a].kind) && PASSAGES$1.has(building.rooms[b].kind) ? "arcade" : "doorway",
				between: [id(one), id(other)],
				edge: sharedEdge(lattice, octagons, one, other)
			};
		});
		const stairs = building.stairs.map(({ kind, room, floor, cell, arrives = cell, over }) => ({
			kind,
			room: names[room],
			bottom: {
				floor,
				cell: id(cell)
			},
			top: {
				floor: floor + 1,
				cell: id(arrives)
			},
			...over ? { over: over.map(id) } : {}
		}));
		const cuts = cutsFor(lattice, octagons, this.radius);
		const floors = range(building.owner.reduce((most, owners, floor) => floor > most && owners.some((owner) => owner >= 0 || owner === -2) ? floor : most, building.mainFloors)).map((i) => ({
			floor: i + 1,
			cuts,
			solid: range(lattice.count).filter((cell) => building.owner[i + 1][cell] === -2).map(id)
		}));
		const gates = this.walls.gates.map((cell) => {
			const [a, b] = [lattice.a(cell), lattice.b(cell)];
			const [[x, y], outside] = [centreOf(lattice, cell), lattice.at(a + Math.sign(a), b + Math.sign(b))];
			return {
				floor: 1,
				cell: id(cell),
				edge: sharedEdge(lattice, octagons, cell, outside),
				inward: [-x / Math.hypot(x, y), -y / Math.hypot(x, y)]
			};
		});
		const plan = {
			recipe: this.recipe,
			seed: this.seed,
			footprint: { radius: this.radius },
			floors,
			rooms,
			openings,
			stairs,
			gate: gates[0],
			gates,
			crown: {
				floor: building.mainFloors,
				cell: id(crown),
				at: centreOf(lattice, crown)
			},
			mirrored: symmetry === "mirror" && symmetryDegree === "full",
			core: this.core.map(id),
			...this.grandThings(names, id),
			walkways: [],
			cloisters: [],
			...this.channel ? { channel: this.crossed(this.channel, names, id) } : {}
		};
		return {
			...plan,
			routes: this.findRoutes(plan)
		};
	}
	/** The channel, and all that stands over it. */
	crossed({ kind, lowest, keepOnBridge }, names, id) {
		const { building, lattice } = this;
		const [[x, y], [s, t]] = [centreOf(lattice, lattice.at(0, 0)), centreOf(lattice, lattice.at(0, 1))];
		return {
			kind,
			lowest,
			keepOnBridge,
			angle: CHANNEL_ANGLE,
			halfWidth: 2.5 * Math.hypot(s - x, t - y),
			cells: range(lattice.count).filter((cell) => building.channel[cell] && building.inside[cell]).map(id),
			bridges: joined(lattice, carriedCells(building, lowest)).map((cells, i) => {
				const rows = new Set(cells.map(lattice.a));
				return {
					id: `bridge-${i + 1}`,
					floor: lowest,
					cells: cells.map(id),
					rooms: this.roomsOn(cells, lowest, building.floors, names),
					isAcross: rows.has(-2) && rows.has(2),
					piers: piersInChannel(lattice, cells)
				};
			})
		};
	}
	roomsOn(cells, from, to, names) {
		const { owner } = this.building;
		return [...new Set(range(to - from + 1).flatMap((i) => cells.flatMap((cell) => {
			const index = owner[from + i][cell];
			return index >= 0 ? [names[index]] : [];
		})))];
	}
	grandThings(names, id) {
		const { building, recipe } = this;
		const { owner, rooms } = building;
		const ofTower = new Set(building.towers.flatMap(({ cells, stem }) => stem ? cells : []));
		const air = [];
		owner.forEach((owners, floor) => owners.forEach((index, cell) => {
			if (index === -4) air.push({
				floor,
				cell: id(cell),
				kind: floor === 1 && building.channel[cell] ? "overChannel" : floor > building.mainFloors && ofTower.has(cell) ? "underTower" : "underArch"
			});
			if (index < 0) return;
			const room = rooms[index];
			if (floor > room.floor && room.kind !== "stairTower" && room.kind !== "straightStair") air.push({
				floor,
				cell: id(cell),
				kind: "overRoom"
			});
		}));
		for (const { cells, landings, from, to } of building.stairwells) for (let floor = from + 1; floor <= to; floor++) for (const cell of cells) if (cell !== landings[floor - from]) air.push({
			floor,
			cell: id(cell),
			kind: "stairwell"
		});
		const roomsOn = (cells, from, to) => this.roomsOn(cells, from, to, names);
		const arches = building.arches.map(({ cells, from, to, length, bays, isMagic }, i) => ({
			id: `arch-${i + 1}`,
			over: cells.some((cell) => owner[1][cell] >= 0 && rooms[owner[1][cell]].kind === "courtyard") ? "court" : "roof",
			floor: from,
			cells: cells.map(id),
			rooms: roomsOn(cells, from, to),
			length,
			bays,
			isMagic,
			piers: isMagic ? [] : this.piersUnder(cells, from, true)
		}));
		for (const room of rooms) {
			const floor = room.floor + room.floorsHigh;
			if (recipe.roomSizes === "usual" || room.kind !== "greatHall" || room.floorsHigh < 2 || floor > building.mainFloors) continue;
			const over = room.cells.filter((cell) => owner[floor][cell] >= 0);
			const carried = roomsOn(over, floor, floor);
			if (carried.length < 2) continue;
			const piers = this.breadthOf(room.cells) > 3 ? this.piersUnder(room.cells, floor, false) : [];
			const breadth = this.breadthOf(room.cells);
			const isMagic = recipe.magic > 0 && piers.length > 0;
			arches.push({
				id: `arch-${arches.length + 1}`,
				over: "hall",
				floor,
				cells: over.map(id),
				rooms: carried,
				length: breadth,
				bays: isMagic ? 1 : Math.ceil(breadth / 3),
				isMagic,
				piers: isMagic ? [] : piers
			});
		}
		return {
			air,
			arches,
			towers: building.towers.map(({ cells, from, to, turrets, stem }, i) => ({
				id: `tower-${i + 1}`,
				cells: cells.map(id),
				from,
				to,
				turrets: turrets.map(id),
				standsOn: stem ? `tower-${building.towers.findIndex((below) => below.stem === null && stem.every((cell) => below.cells.includes(cell))) + 1}` : null,
				stem: (stem ?? []).map(id)
			})),
			stairwells: building.stairwells.map(({ cells, from, to, landings, isMagic }, i) => ({
				id: `stairwell-${i + 1}`,
				cells: cells.map(id),
				from,
				to,
				landings: landings.map(id),
				isMagic
			})),
			scales: this.scaledShapes()
		};
	}
	/** How far a vault has to reach over a room: the side of the largest square of cells inside it. The walls' own corners carry the rest. */
	breadthOf(cells) {
		const { lattice } = this;
		const group = new Set(cells);
		let breadth = 1;
		const holds = (corner, side) => range(side * side).every((i) => group.has(lattice.at(lattice.a(corner) + Math.floor(i / side), lattice.b(corner) + i % side)));
		while (cells.some((corner) => holds(corner, breadth + 1))) breadth++;
		return breadth;
	}
	/**
	* Where piers stand under a group of cells that is carried over open space, so that no arch is longer than one can be.
	* A block on arches has them in rows across it, at its long sides and between. A hall has walls all round, and needs
	* them only where it is broad both ways.
	*/
	piersUnder(cells, floor, isOpenSided) {
		const { building, lattice } = this;
		const group = new Set(cells);
		const [as, bs] = [cells.map(lattice.a), cells.map(lattice.b)];
		const [a0, a1, b0, b1] = [
			Math.min(...as),
			Math.max(...as),
			Math.min(...bs),
			Math.max(...bs)
		];
		/** The lines between cells, from one end to the other, where a row of piers goes. */
		const lines = (from, to) => {
			const bays = Math.ceil((to - from + 1) / 3);
			return Array.from({ length: bays - 1 }, (_, i) => from + Math.round((i + 1) * (to - from + 1) / bays));
		};
		const arch = isOpenSided ? building.arches.find((one) => one.cells[0] === cells[0]) : null;
		const [linesA, linesB] = [lines(a0, a1), lines(b0, b1)];
		return (arch === null ? linesA.flatMap((a) => linesB.map((b) => [a, b])) : arch.along === "a" ? linesA.flatMap((a) => [
			b0,
			...linesB,
			b1 + 1
		].map((b) => [a, b])) : linesB.flatMap((b) => [
			a0,
			...linesA,
			a1 + 1
		].map((a) => [a, b]))).flatMap(([a, b]) => {
			const round = [
				[a - 1, b - 1],
				[a - 1, b],
				[a, b - 1],
				[a, b]
			].map(([x, y]) => lattice.at(x, y)).filter((cell) => group.has(cell));
			if (round.length < (isOpenSided ? 1 : 4)) return [];
			let from = floor;
			while (from > 1 && round.every((cell) => building.owner[from - 1][cell] === -4 || building.owner[from - 1][cell] >= 0 && this.isOpenBelow(building.owner[from - 1][cell], from - 1, floor))) from--;
			const [x, y] = [centreOf(lattice, lattice.at(a - 1, b - 1)), centreOf(lattice, lattice.at(a, b))];
			return from < floor ? [{
				at: [(x[0] + y[0]) / 2, (x[1] + y[1]) / 2],
				from,
				to: floor
			}] : [];
		});
	}
	/** Whether a pier can come down through this floor of a room: it is open space, or a court, or the hall under the arch. */
	isOpenBelow(index, floor, carried) {
		const room = this.building.rooms[index];
		return room.kind === "courtyard" || room.kind === "greatHall" && room.floor <= floor && room.floor + room.floorsHigh === carried;
	}
	scaledShapes() {
		const { building, lattice, recipe: { scales }, scaledKeep, walls } = this;
		if (scales < 2) return [];
		const id = (cell) => cellId(lattice, cell);
		const shape = (what, size, middle) => {
			const [a, b] = [lattice.a(middle), lattice.b(middle)];
			return {
				what,
				size,
				centre: centreOf(lattice, middle),
				cells: range(lattice.count).filter((cell) => isInEightSided(size, lattice.a(cell) - a, lattice.b(cell) - b)).map(id),
				corners: eightCorners(size).map(([da, db]) => id(lattice.at(a + da, b + db)))
			};
		};
		return [
			shape("wall", walls.deep, lattice.at(0, 0)),
			shape("keep", scaledKeep, this.crown),
			...scales < 3 ? [] : building.towers.filter(({ stem }) => stem === null).map(({ cells }) => {
				const mean = (of) => Math.round(cells.reduce((sum, cell) => sum + of(cell), 0) / cells.length);
				return shape("tower", 2, lattice.at(mean(lattice.a), mean(lattice.b)));
			})
		];
	}
	/** Follows each of the topology's paths through its own rooms, corridors and stairs, by the shortest walk. */
	findRoutes({ rooms, openings, stairs, gate, crown }) {
		const key = ({ floor, cell }) => `${floor}/${cell}`;
		const ways = /* @__PURE__ */ new Map();
		const join = (one, other) => {
			for (const [from, to] of [[one, other], [other, one]]) ways.set(key(from), [...ways.get(key(from)) ?? [], to]);
		};
		for (const { floor, between: [one, other] } of openings) join({
			floor,
			cell: one
		}, {
			floor,
			cell: other
		});
		for (const { bottom, top } of stairs) join(bottom, top);
		return this.topology.paths.map((path) => {
			const steps = new Set(path.slice(1).flatMap((to, i) => [`${path[i]} ${to}`, `${to} ${path[i]}`]));
			const own = new Set(rooms.filter(({ place, connection }) => place !== null && path.includes(place) || connection !== null && steps.has(`${connection.from} ${connection.to}`)).flatMap(({ floor, floorsHigh, cells }) => cells.flatMap((cell) => Array.from({ length: floorsHigh }, (_, i) => key({
				floor: floor + i,
				cell
			})))));
			const cameFrom = /* @__PURE__ */ new Map([[key(gate), null]]);
			const queue = [{
				floor: gate.floor,
				cell: gate.cell
			}];
			for (const here of queue) for (const next of ways.get(key(here)) ?? []) {
				if (!own.has(key(next)) || cameFrom.has(key(next))) continue;
				cameFrom.set(key(next), here);
				queue.push(next);
			}
			if (!cameFrom.has(key(crown))) throw new Error(`The way along the path ${path.join(" – ")} is broken.`);
			const route = [];
			for (let at = {
				floor: crown.floor,
				cell: crown.cell
			}; at; at = cameFrom.get(key(at))) route.push(at);
			return route.reverse();
		});
	}
};
// ../edsaperia/castle/src/castle/heads.ts
/** The head under the feet of the ribs over a column. With no rib over it, it stops at `otherwise`, with nothing on it. */
function headUnder(feet, otherwise) {
	if (feet.length === 0) return {
		abacus: otherwise,
		springer: otherwise
	};
	const [starting, passing] = [feet.filter(({ passes }) => !passes), feet.filter(({ passes }) => passes)];
	if (starting.length === 0) return {
		abacus: otherwise,
		springer: otherwise,
		stilt: Math.max(...passing.map(({ under }) => under))
	};
	const head = {
		abacus: Math.min(...starting.map(({ under }) => under)),
		springer: Math.max(...starting.map(({ top }) => top))
	};
	return passing.length ? {
		...head,
		stilt: Math.max(...passing.map(({ under }) => under))
	} : head;
}
/** The profile of what stands on a column's abacus, as [radius, height] from its top: the springer, `wide` round, and any stilt, `narrow`. */
function overAbacus({ abacus, springer, stilt }, wide, narrow) {
	const over = springer > abacus + 1e-6 ? [[wide, abacus], [wide, springer]] : [];
	if (stilt === void 0 || stilt < springer + .02) return over;
	return [
		...over,
		[narrow, springer],
		[narrow, stilt]
	];
}
// ../edsaperia/castle/src/castle/compoundPier.ts
/** Free-standing among the cells of a room: no broader than the plain column's room (`COLUMN` and its foot), to keep its ways clear. */
var FREE_PILLAR = {
	core: .085,
	shaft: .04,
	plinth: .17
};
/** Against a wall, where a plain pier was. */
var WALL_PILLAR = {
	core: .13,
	shaft: .058,
	plinth: .24
};
/** Under a wide vault, from pier to pier. */
var GREAT_PILLAR = {
	core: .18,
	shaft: .08,
	plinth: .34
};
/** A wide vault's pillars have a shaft under each arch from pier to pier, along the plan's diagonals, and under each crease between. */
var WIDE_SHAFTS = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4);
/** How high the plinth is, and the shafts' bases on it. */
var PLINTH$1 = .15;
/** The capital, from its necking to the top of the abacus over it. */
var CAPITAL = .2;
var ABACUS = .055;
/** How far round a shaft can be seen past the core, either way from straight out. */
var SEEN$1 = 100 / 180 * Math.PI;
/** The rooms whose vaults stand on compound pillars: great halls, the top room, and any other room more than a storey high. Humbler rooms keep plain columns. */
var hasCompoundPillars = ({ kind, floorsHigh }) => kind === "greatHall" || kind === "topRoom" || floorsHigh > 1 && ![
	"stairTower",
	"straightStair",
	"stairwell",
	"corridor",
	"courtyard",
	"bridge",
	"wallWalk"
].includes(kind);
/** Each room's shafts are all round, or all filleted. */
var shaftStyleOf = ({ id }, chance) => chance(`shafts ${id}`) < .5 ? "round" : "filleted";
/**
* The shafts in one cell's corner of a pillar, given the angles of all the pillar's shafts: one strictly inside the
* corner is all here, and one along either of its sides has its half here.
*/
function shaftsIn({ from, to }, angles, top) {
	const TOUCH = .02;
	return angles.flatMap((angle) => {
		let turn = angle;
		while (turn < from - TOUCH) turn += 2 * Math.PI;
		while (turn > from + 2 * Math.PI - TOUCH) turn -= 2 * Math.PI;
		const [isFrom, isTo] = [Math.abs(turn - from) < TOUCH, Math.abs(turn + 2 * Math.PI - to) < TOUCH || Math.abs(turn - to) < TOUCH];
		if (isFrom && isTo) return [{
			angle: from,
			top,
			part: "whole"
		}];
		if (isFrom) return [{
			angle: from,
			top,
			part: "after"
		}];
		if (isTo) return [{
			angle: to,
			top,
			part: "before"
		}];
		return turn < to ? [{
			angle: turn,
			top,
			part: "whole"
		}] : [];
	});
}
/** How far from a pillar's middle its shafts stand: a little out from the core, so that each casts its own shadow. */
var shaftReach = ({ core, shaft }) => core + .4 * shaft;
/** Where a shaft stands, in plan. */
var shaftAt = ([x, y], size, angle) => [x + shaftReach(size) * Exact.cos(angle), y + shaftReach(size) * Exact.sin(angle)];
/** The angles a part of a shaft runs between, round its own middle. */
function arcOf({ angle, part }) {
	if (part === "after") return [angle, angle + SEEN$1];
	if (part === "before") return [angle - SEEN$1, angle];
	return [angle - SEEN$1, angle + SEEN$1];
}
/** A surface of revolution round `at`, between two angles, through a profile of [radius, height] from the bottom up. */
function turned(maker, material, [x, y], [from, to], segments, base, profile) {
	const angles = Array.from({ length: segments + 1 }, (_, i) => from + (to - from) * i / segments);
	const place = (angle, [r, z]) => [
		x + r * Exact.cos(angle),
		y + r * Exact.sin(angle),
		base + z
	];
	for (let i = 1; i < angles.length; i++) for (let j = 1; j < profile.length; j++) {
		const [low, high] = [profile[j - 1], profile[j]];
		maker.face(material, [
			place(angles[i - 1], low),
			place(angles[i], low),
			place(angles[i], high),
			place(angles[i - 1], high)
		]);
	}
}
/** A shaft's profile in one storey. */
function shaftProfile(r, { hasFoot, head, height = FLOOR$3 }) {
	const foot = hasFoot ? [
		[r + .014, PLINTH$1],
		[r + .014, .195],
		[r + .005, .22],
		[r + .01, .24],
		[r, .27]
	] : [[r, 0]];
	if (head === void 0) return [...foot, [r, height]];
	const neck = head - CAPITAL;
	return [
		...foot,
		[r, neck],
		[r + .012, neck + .015],
		[r, neck + .03],
		[r + .03, head - ABACUS - .03],
		[r + .04, head - ABACUS]
	];
}
/** The core's profile in one storey: the plinth, the core itself, and the abacus over all the capitals. */
function coreProfile(size, { hasFoot, head, springer, stilt, sink = 0, height = FLOOR$3 }) {
	const { core, plinth } = size;
	const foot = hasFoot ? [
		[plinth, -sink],
		[plinth, .09999999999999999],
		[plinth - .02, PLINTH$1],
		[core, PLINTH$1]
	] : [[core, 0]];
	if (head === void 0) return [...foot, [core, height]];
	const reach = abacusReach(size);
	const over = overAbacus({
		abacus: head,
		springer: springer ?? head,
		stilt
	}, reach - .01, core);
	return [
		...foot,
		[core, head - ABACUS],
		[reach, head - ABACUS],
		[reach, head],
		...over
	];
}
/** How far a pillar's abacus reaches from its middle: over every shaft's capital. */
var abacusReach = ({ core, shaft }) => core + .4 * shaft + shaft + .045;
/**
* The part of a compound pillar in one corner of a cell, in one storey: its core, its plinth and abacus, and its shafts.
* Each shaft's capital may be at its own height, under its own rib.
*/
function compoundPier(maker, { at, from, to }, size, storey, shafts, style = "round") {
	if (storey.drop && storey.hasFoot) {
		compoundPier(maker, {
			at,
			from,
			to
		}, size, {
			base: storey.base - storey.drop,
			hasFoot: true,
			height: storey.drop
		}, shafts, style);
		storey = {
			...storey,
			hasFoot: false
		};
	}
	const segments = Math.max(1, Math.round((to - from) / (Math.PI / 4)));
	const heads = shafts.map(({ top }) => top);
	const head = storey.head === void 0 ? void 0 : heads.length ? Math.min(...heads) : storey.head;
	turned(maker, "Carved stone", at, [from, to], segments, storey.base, coreProfile(size, {
		...storey,
		head
	}));
	for (const shaft of shafts) {
		const own = {
			...storey,
			head: storey.head === void 0 ? void 0 : shaft.top
		};
		const middle = shaftAt(at, size, shaft.angle);
		turned(maker, "Carved stone", middle, arcOf(shaft), shaft.part === "whole" ? 4 : 2, storey.base, shaftProfile(size.shaft, own));
		if (style === "filleted") fillet(maker, middle, shaft, size.shaft, own);
	}
}
/** The narrow flat band down the face of a filleted shaft, from its base to its necking. */
function fillet(maker, [x, y], { angle, part }, r, { base, hasFoot, head, height = FLOOR$3 }) {
	const [low, high] = [hasFoot ? .27 : 0, head === void 0 ? height : head - CAPITAL];
	const [c, s] = [Exact.cos(angle), Exact.sin(angle)];
	const [width, proud] = [r * .45, .012];
	const at = (side, out, z) => [
		x + c * out - s * side,
		y + s * out + c * side,
		base + z
	];
	const sides = part === "whole" ? [-width, width] : part === "after" ? [0, width] : [-width, 0];
	const [near, far] = [r - .004, r + proud];
	maker.face("Carved stone", [
		at(sides[0], far, low),
		at(sides[1], far, low),
		at(sides[1], far, high),
		at(sides[0], far, high)
	]);
	if (part !== "after") maker.face("Carved stone", [
		at(-width, near, low),
		at(-width, far, low),
		at(-width, far, high),
		at(-width, near, high)
	]);
	if (part !== "before") maker.face("Carved stone", [
		at(width, far, low),
		at(width, near, low),
		at(width, near, high),
		at(width, far, high)
	]);
}
// ../edsaperia/castle/src/castle/vaultBays.ts
/** Whether a hall is vaulted wide, from pier to pier, with no columns between: the high halls of a castle with large rooms. */
var isWideHall = ({ recipe }, { kind, floorsHigh, cells }) => recipe.roomSizes !== "usual" && kind === "greatHall" && floorsHigh > 1 && cells.length >= 9;
/** The two ways that rows of cells run, and how many cells along each some cells reach, with places counted in cells from the plan's middle. */
function rowsOf(storeys, cells) {
	const step = Math.SQRT2 * H;
	const [as, bs] = [[], []];
	for (const id of cells) {
		const [x, y] = storeys.cells.get(id).centre;
		as.push((x + y) / (2 * H));
		bs.push((y - x) / (2 * H));
	}
	const span = (all) => [(Math.round(Math.min(...all)) - .5) * step, (Math.round(Math.max(...all)) + .5) * step];
	return {
		rows: {
			origin: [0, 0],
			a: [Math.SQRT1_2, Math.SQRT1_2],
			b: [-Math.SQRT1_2, Math.SQRT1_2]
		},
		as: span(as),
		bs: span(bs)
	};
}
/** A block's bays: the lines they lie between, both ways. These are the lines that the plan's piers are on. */
function divide([a0, a1], [b0, b1], countA, countB) {
	const step = Math.SQRT2 * H;
	const lines = (from, to, bays) => Array.from({ length: bays + 1 }, (_, i) => from + Math.round(i * (to - from) / step / bays) * step);
	const [linesA, linesB] = [lines(a0, a1, countA), lines(b0, b1, countB)];
	const bays = linesA.slice(1).flatMap((a, i) => linesB.slice(1).map((b, j) => ({
		a: [linesA[i], a],
		b: [linesB[j], b],
		isEnd: [
			i === 0,
			i === linesA.length - 2,
			j === 0,
			j === linesB.length - 2
		]
	})));
	return {
		linesA,
		linesB,
		bays,
		widest: Math.max(...bays.map(({ a, b }) => Math.max(a[1] - a[0], b[1] - b[0]))) / 2 - HALF_BAND
	};
}
/** How many bays some length is divided into: by magic, one. */
var baysIn = ([from, to], isMagic) => isMagic ? 1 : Math.ceil((to - from) / (Math.SQRT2 * H) / 3 - 1e-6);
/** The same for the vault of a wide hall, which its walls carry, and piers where it is wide both ways. */
function shapeOfHall(plan, storeys, { id, cells, floor, floorsHigh }) {
	const { rows, as, bs } = rowsOf(storeys, cells);
	const isMagic = plan.recipe.magic > 0;
	const { linesA, linesB, bays, widest } = divide(as, bs, baysIn(as, isMagic), baysIn(bs, isMagic));
	const top = (floor + floorsHigh - 1) * FLOOR$3 - .1;
	const own = new Set(cells);
	const step = Math.SQRT2 * H;
	const at = (a, b) => [rows.a[0] * a + rows.b[0] * b, rows.a[1] * a + rows.b[1] * b];
	const piers = linesA.slice(1, -1).flatMap((a) => linesB.slice(1, -1).flatMap((b) => [
		[-1, -1],
		[-1, 1],
		[1, -1],
		[1, 1]
	].every(([s, t]) => own.has(storeys.cellAt(...at(a + s * step / 2, b + t * step / 2)) ?? "")) ? [at(a, b)] : []));
	const hasGallery = plan.walkways.some((one) => one.kind === "gallery" && one.over === id && one.floor === floor + floorsHigh - 1);
	return {
		rows,
		bays,
		widest,
		top,
		springing: top - Math.min(hasGallery ? .8 : 1.25, widest * 1.1),
		piers
	};
}
/** How a great arch's vaults are divided into bays, where they stand and how high they spring. */
function shapeOfArch(storeys, { cells, floor, length, bays: count, isMagic }) {
	const { rows, as, bs } = rowsOf(storeys, cells);
	const step = Math.SQRT2 * H;
	const isAlongA = Math.round((as[1] - as[0]) / step) === length && [as[0] - step / 2, as[1] + step / 2].every((s) => {
		const t = bs[0] + step / 2;
		return isBuilt(storeys.at(floor - 1, storeys.cellAt(rows.a[0] * s + rows.b[0] * t, rows.a[1] * s + rows.b[1] * t)));
	});
	const { linesA, linesB, bays, widest } = divide(as, bs, isAlongA ? count : baysIn(as, isMagic), isAlongA ? baysIn(bs, isMagic) : count);
	let low = floor - 1;
	while (low > 1 && cells.every((id) => !isBuilt(storeys.at(low - 1, id)))) low--;
	const [ground, top] = [(low - 1) * FLOOR$3, (floor - 1) * FLOOR$3 - .24];
	return {
		rows,
		bays,
		widest,
		linesA,
		linesB,
		isAlongA,
		top,
		springing: Math.max(ground + 1.2, top - widest * 1.1)
	};
}
// ../edsaperia/castle/src/castle/vaultRibs.ts
/** How broad and how deep a wide vault's ribs are. */
var WIDE_RIB = {
	half: .06,
	deep: .09
};
/** The head of a pillar under a wide vault whose ribs start on it at a springing (heads.ts). */
var wideHead = (springing) => headUnder([{
	under: springing - WIDE_RIB.deep,
	top: springing
}], springing);
/** How many pieces a rib is drawn in. */
var PIECES = 8;
/**
* The ribs of a wide vault over some bays. `isIn` says whether a place in plan is under the vault, and `coreAt` how
* far from its middle the shafts stand of a pillar where bays meet, if one stands there. A crease's rib starts at its
* shaft, and an arch's rib runs between the shafts at its two ends.
*/
function vaultRibs(rows, bays, facets, springing, isIn, coreAt) {
	const at = (a, b) => [rows.a[0] * a + rows.b[0] * b, rows.a[1] * a + rows.b[1] * b];
	const height = (p) => {
		const z = heightOver(facets, p);
		return Number.isFinite(z) ? z : springing;
	};
	const ribs = [];
	for (const { a: [a0, a1], b: [b0, b1] } of bays) {
		const [ma, mb] = [(a0 + a1) / 2, (b0 + b1) / 2];
		const [ra, rb] = [(a1 - a0) / 2 - HALF_BAND, (b1 - b0) / 2 - HALF_BAND];
		for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
			const corner = [ma + sa * (ra + HALF_BAND), mb + sb * (rb + HALF_BAND)];
			if (!isIn(at(ma + sa * ra * .5, mb + sb * rb * .5))) continue;
			const core = coreAt(at(...corner));
			const start = core === void 0 ? [] : [[corner[0] - sa * core / Math.SQRT2, corner[1] - sb * core / Math.SQRT2]];
			const crease = Array.from({ length: 9 }, (_, i) => [ma + sa * ra * (1 - i / PIECES), mb + sb * rb * (1 - i / PIECES)]);
			ribs.push({
				kind: "crease",
				line: [...start, ...crease].map(([a, b]) => [...at(a, b), height(at(a, b))]),
				kept: start.length
			});
		}
	}
	const linesA = [...new Set(bays.flatMap(({ a }) => a))].sort((p, q) => p - q);
	const linesB = [...new Set(bays.flatMap(({ b }) => b))].sort((p, q) => p - q);
	const along = (fixed, from, to, isA) => {
		const place = (k) => isA ? at(fixed, k) : at(k, fixed);
		const aside = (k, by) => isA ? at(fixed + by, k) : at(k, fixed + by);
		const middle = (from + to) / 2;
		if (!isIn(aside(middle, .3)) || !isIn(aside(middle, -.3))) return;
		const [s, t] = [from + (coreAt(place(from)) ?? 0), to - (coreAt(place(to)) ?? 0)];
		const line = Array.from({ length: 9 }, (_, i) => place(s + (t - s) * i / PIECES));
		ribs.push({
			kind: "arch",
			line: line.map((p) => [...p, height(p)])
		});
	};
	for (const a of linesA.slice(1, -1)) linesB.slice(1).forEach((b, j) => along(a, linesB[j], b, true));
	for (const b of linesB.slice(1, -1)) linesA.slice(1).forEach((a, j) => along(b, linesA[j], a, false));
	return ribs.flatMap(({ kind, line, kept = 0 }) => partsInside(line, isIn, kept).map((part) => ({
		kind,
		line: part
	})));
}
/** How finely a rib is looked along for where it leaves its hall: into this many steps for each of its pieces. */
var STEPS$3 = 12;
/**
* The parts of a line under the vault. A hall need not fill all of its bays, and a rib ends at the wall where it does
* not. The first `kept` pieces count as under the vault whatever is under them, but only as the start of a part that
* goes on past them.
*/
function partsInside(line, isIn, kept = 0) {
	const parts = [{
		places: [],
		reaches: -1
	}];
	line.slice(1).forEach((q, i) => {
		const p = line[i];
		const at = (step) => [
			0,
			1,
			2
		].map((axis) => p[axis] + (q[axis] - p[axis]) * step / STEPS$3);
		Array.from({ length: STEPS$3 }, (_, step) => {
			const [x, y] = at(step + .5);
			return i < kept || isIn([x, y]);
		}).forEach((inside, step) => {
			const part = parts.at(-1);
			if (!inside) {
				if (part.places.length) parts.push({
					places: [],
					reaches: -1
				});
				return;
			}
			part.reaches = i;
			if (part.places.length === 0) part.places.push(at(step), at(step + 1));
			else if (step === 0) part.places.push(at(1));
			else part.places[part.places.length - 1] = at(step + 1);
		});
	});
	return parts.filter(({ places, reaches }) => places.length > 1 && reaches >= kept).map(({ places }) => places);
}
/** How far from its middle the shafts stand of whichever of some pillars stands at a place: matched by distance, as places worked out two ways round may not round alike. */
var coresAt = (pillars) => ([x, y]) => pillars.find(({ at }) => Math.hypot(at[0] - x, at[1] - y) < 1e-4)?.core;
/** Draws a rib: its underside and both its sides, hanging from its line. */
function drawRib(maker, { line }, { half, deep } = WIDE_RIB) {
	line.slice(1).forEach((q, i) => {
		const p = line[i];
		const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
		if (length < 1e-6) return;
		const [nx, ny] = [-(q[1] - p[1]) / length, (q[0] - p[0]) / length];
		const on = ([x, y, z], side, down) => [
			x + nx * side,
			y + ny * side,
			z - down
		];
		maker.face("Carved stone", [
			on(p, half, deep),
			on(q, half, deep),
			on(q, -half, deep),
			on(p, -half, deep)
		]);
		maker.face("Carved stone", [
			on(p, half, 0),
			on(q, half, 0),
			on(q, half, deep),
			on(p, half, deep)
		]);
		maker.face("Carved stone", [
			on(q, -half, 0),
			on(p, -half, 0),
			on(p, -half, deep),
			on(q, -half, deep)
		]);
	});
}
/**
* Where a wide hall's compound pillars stand: free where all four cells round a place where its bays meet are the
* hall's, and against its walls where some are and the place is a corner of one of its cells.
*/
function hallPillars(plan, storeys, room) {
	const { rows, bays } = shapeOfHall(plan, storeys, room);
	const own = new Set(room.cells);
	const corners = new Set(room.cells.flatMap((id) => storeys.cells.get(id).sides.map(({ from }) => pointKey(from))));
	const step = Math.SQRT2 * H;
	const at = (a, b) => [rows.a[0] * a + rows.b[0] * b, rows.a[1] * a + rows.b[1] * b];
	const [linesA, linesB] = [[...new Set(bays.flatMap(({ a }) => a))], [...new Set(bays.flatMap(({ b }) => b))]];
	const [free, wall] = [[], []];
	for (const a of linesA) for (const b of linesB) {
		const inside = [
			[-1, -1],
			[-1, 1],
			[1, -1],
			[1, 1]
		].filter(([s, t]) => own.has(storeys.cellAt(...at(a + s * step / 2, b + t * step / 2)) ?? "")).length;
		if (inside === 4) free.push(at(a, b));
		else if (inside > 0 && corners.has(pointKey(at(a, b)))) wall.push(at(a, b));
	}
	return {
		free,
		wall
	};
}
// ../edsaperia/castle/src/castle/cutOut.ts
/** Above 0 where a place is to the left of the way from one point to another. */
var isLeft = ([ax, ay], [bx, by], x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
/** What is left of a flat convex face outside some convex outlines in plan, in convex pieces. */
function cutOut(face, holes) {
	let left = [[...face]];
	for (const hole of holes) left = left.flatMap((piece) => {
		const kept = [];
		let inside = piece;
		for (let i = 0; i < hole.length && inside.length > 2; i++) {
			const [p, q] = [hole[i], hole[(i + 1) % hole.length]];
			const [out, on] = [[], []];
			inside.forEach((a, k) => {
				const b = inside[(k + 1) % inside.length];
				const [s, t] = [isLeft(p, q, a[0], a[1]), isLeft(p, q, b[0], b[1])];
				if (s >= 0) on.push(a);
				if (s <= 0) out.push(a);
				if (s > 0 && t < 0 || s < 0 && t > 0) {
					const cut = a.map((v, axis) => v + (b[axis] - v) * s / (s - t));
					on.push(cut);
					out.push(cut);
				}
			});
			if (out.length > 2 && hasSize(out)) kept.push(out);
			inside = on;
		}
		return inside.length > 2 && hasSize(inside) ? kept : [piece];
	});
	return left;
}
/** Whether a piece has any size to speak of, level or upright: more than 0.2 square centimetres. */
function hasSize(piece) {
	const [ax, ay, az = 0] = piece[0];
	let [x, y, z] = [
		0,
		0,
		0
	];
	for (let i = 2; i < piece.length; i++) {
		const [[bx, by, bz = 0], [cx, cy, cz = 0]] = [piece[i - 1], piece[i]];
		x += (by - ay) * (cz - az) - (bz - az) * (cy - ay);
		y += (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
		z += (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
	}
	return Math.hypot(x, y, z) > 1e-5;
}
// ../edsaperia/castle/src/castle/chapel.ts
/** The rooms that could be a chapel, best first: destination rooms two storeys high and six cells; or two storeys and four cells; or one storey and six. */
var TIERS = [
	({ floorsHigh, cells }) => floorsHigh >= 2 && cells.length >= 6,
	({ floorsHigh, cells }) => floorsHigh >= 2 && cells.length >= 4,
	({ cells }) => cells.length >= 6
];
/**
* How long a room is along the plan's way it is longest along, and that way. Where most of its cells are tilted squares,
* which meet each other along the diagonals, only the diagonals are tried, for its rows to run with its cells.
*/
function longWay(storeys, room) {
	const centres = room.cells.map((id) => storeys.cells.get(id).centre);
	return (room.cells.filter((id) => storeys.cells.get(id).cell.shape === "tiltedSquare").length * 2 >= room.cells.length ? [1, 3] : [
		0,
		1,
		2,
		3
	]).map((k) => {
		const way = [Exact.cos(k * Math.PI / 4), Exact.sin(k * Math.PI / 4)];
		const along = centres.map(([x, y]) => x * way[0] + y * way[1]);
		return {
			way,
			length: Math.max(...along) - Math.min(...along)
		};
	}).reduce((best, one) => one.length > best.length + 1e-6 ? one : best);
}
/** The rooms that could be chapels, best first: by their kind, then the longest. A castle with many destination rooms has two chapels, any other one. */
function chapelRooms(plan, storeys) {
	const asked = plan.rooms.filter(({ purpose }) => purpose === "chapel");
	if (asked.length > 0 && plan.critical) return {
		candidates: asked,
		wanted: asked.length
	};
	const destinations = plan.rooms.filter(({ kind, purpose }) => kind === "destinationRoom" && !purpose);
	const tierOf = (room) => TIERS.findIndex((isFit) => isFit(room));
	const candidates = destinations.filter((room) => tierOf(room) >= 0).sort((a, b) => tierOf(a) - tierOf(b) || longWay(storeys, b).length - longWay(storeys, a).length || a.id.localeCompare(b.id));
	return {
		candidates: [...asked, ...candidates],
		wanted: asked.length + destinations.length >= 10 ? 2 : 1
	};
}
// ../edsaperia/castle/src/castle/piersUnder.ts
/** Each storey of each pier, once. `isCarried` says what needs none, for a vault carries it. */
function* piersUnder(storeys, rooms, isCarried = () => false) {
	const cellsAt = /* @__PURE__ */ new Map();
	for (const { id, sides } of storeys.cells.values()) for (const { from: p } of sides) cellsAt.set(pointKey(p), [...cellsAt.get(pointKey(p)) ?? [], id]);
	const done = /* @__PURE__ */ new Set();
	for (const room of rooms.filter(({ floor }) => floor > 1)) for (const id of room.cells) {
		if (isBuilt(storeys.at(room.floor - 1, id)) || isCarried(room.floor - 1, id) || isLanding(storeys.plan, room.floor, id)) continue;
		for (const at of storeys.cells.get(id).cell.outline) for (let floor = room.floor - 1; floor >= 1; floor--) {
			const key = `${floor} ${pointKey(at)}`;
			if (done.has(key) || cellsAt.get(pointKey(at)).some((beside) => isBuilt(storeys.at(floor, beside)))) break;
			done.add(key);
			yield {
				at,
				floor
			};
		}
	}
}
// ../edsaperia/castle/src/castle/climbWindow.ts
/** Lower than this, 12 m over the ground, it is not high. */
var LOWEST$1 = 4;
/** Clear storeys of wall under it, open air straight out from it in grid units, and width of straight wall: the least that will do, and the most that is any better. */
var CLEAR$2 = {
	least: 2,
	most: 5
};
var AIR = {
	least: 2.4,
	most: 4.5,
	step: .35
};
var WIDE = {
	least: 2.3,
	most: 6,
	step: .1
};
/** No more cells than this from it to the first stop, about 90 m: the climb is the opening, and not a long walk after it. */
var FURTHEST$1 = 38;
/** Beyond this many, each counts twice. */
var NEAR = 14;
/** The least width of the wall it is in. */
var LEAST_SIDE$2 = 1.2;
/** What stands so near a walkway's wall may be on the walkway. */
var WALKWAY = .7;
/** The wall is climbed no nearer than this to its ends, where another may stand out from it. */
var ENDS$1 = .2;
/** No further than this is looked for how much is seen from the wall, in grid units. */
var VIEW = 20;
/** The window's middle is so far from both ends of it. */
var BESIDE = .5;
/** What each is worth, in cells walked to the first stop. A room that somebody has a stop in is had only where there is no other: whoever climbs in has a door to go through first. */
var WORTH$2 = {
	stop: 1e3,
	storey: 8,
	air: 2,
	wide: 1.5,
	room: 5,
	view: .8
};
/** A bridge's pier whose middle is so near the wall is in the way of the climb, whose camera needs 3.6 m, as far as this to each side of it. */
var PIER_BEFORE = {
	out: metres(3.6) + PIER,
	aside: PIER + .1
};
/** Not a window to come in by: outside, or no floor to drop on to. */
var NOT_IN = /* @__PURE__ */ new Set([
	"bridge",
	"wallWalk",
	"stairTower",
	"straightStair",
	"stairwell",
	"topRoom",
	"courtyard",
	"cloister",
	"gateHall"
]);
/** Every cell that can be walked to from a room, but not through the top room: how many cells it is, and the next on the way back. */
function walkFrom(storeys, room) {
	const { plan, cells } = storeys;
	const next = /* @__PURE__ */ new Map();
	const join = (one, other) => {
		for (const [a, b] of [[one, other], [other, one]]) next.set(a, [...next.get(a) ?? [], b]);
	};
	for (const { floor, between: [one, other] } of plan.openings) join(`${floor} ${one}`, `${floor} ${other}`);
	for (const { bottom, top } of plan.stairs) join(`${bottom.floor} ${bottom.cell}`, `${top.floor} ${top.cell}`);
	const own = plan.rooms.find(({ id }) => id === room);
	const steps = new Map((own?.cells ?? []).map((cell) => [`${own.floor} ${cell}`, { far: 0 }]));
	for (const [key, { far }] of steps) {
		const [at, cell] = key.split(" ");
		const floor = Number(at);
		const here = storeys.at(floor, cell);
		const beside = cells.get(cell).sides.flatMap(({ beyond }) => beyond !== void 0 && isRoom(here) && storeys.at(floor, beyond) === here ? [`${floor} ${beyond}`] : []);
		for (const to of [...beside, ...next.get(key) ?? []]) {
			if (steps.has(to)) continue;
			const [f, c] = to.split(" ");
			const there = storeys.at(Number(f), c);
			if (isRoom(there) && there.kind !== "topRoom") steps.set(to, {
				far: far + 1,
				back: key
			});
		}
	}
	return steps;
}
/** The best window to climb to in a castle whose heist has someone come in by one, if it has any that will do. `isFree` says whether a wall can have a window. Unless `areThereBridges`, it is the one that it would have but for their piers. */
function chooseClimbWindow(storeys, roofs, isFree, areThereBridges = true) {
	const { stops } = storeys.plan.critical ?? { stops: [] };
	const who = stops.find(({ asked }) => asked.wayIn === "by a window")?.asked.who;
	const first = stops.find((stop) => stop.given && stop.asked.who === who && !stop.asked.wayIn);
	if (who === void 0 || !first?.given) return void 0;
	const steps = walkFrom(storeys, first.room);
	const stopsIn = new Set(stops.flatMap((stop) => stop.given && !stop.asked.wayIn ? [stop.room] : []));
	const tower = storeys.plan.climbingTower?.window;
	let best;
	for (const room of storeys.plan.rooms) {
		if ((tower === void 0 ? room.floor < LOWEST$1 : room.id !== tower) || room.openToSky || NOT_IN.has(room.kind)) continue;
		for (const id of room.cells) {
			const far = steps.get(`${room.floor} ${id}`)?.far;
			if (far === void 0 || tower === void 0 && far > FURTHEST$1) continue;
			const cell = storeys.cells.get(id);
			cell.sides.forEach((side, i) => {
				if (side.length < LEAST_SIDE$2 || !isFree(room, cell, i)) return;
				const found = wallBelow(storeys, roofs, room.floor, side, areThereBridges ? bridgePiersOf(storeys) : []);
				if (!found) return;
				const { clear, air, view, wall } = found;
				const wide = distance(wall.from, wall.to);
				const cost = far + Math.max(0, far - NEAR) - WORTH$2.storey * clear - WORTH$2.air * air - WORTH$2.view * view - WORTH$2.wide * Math.min(WIDE.most, wide) + (room.kind === "corridor" ? WORTH$2.room : 0) + (stopsIn.has(room.id) ? WORTH$2.stop : 0);
				if (!best || cost < best.cost - 1e-9) best = {
					window: {
						room: room.id,
						floor: room.floor,
						cell: id,
						side: i,
						wall
					},
					cost
				};
			});
		}
	}
	if (!best) return void 0;
	const { floor, cell, side } = best.window;
	const way = [{
		floor,
		cell: storeys.cells.get(cell).sides[side].beyond
	}];
	for (let key = `${floor} ${cell}`; key; key = steps.get(key)?.back) way.push({
		floor: Number(key.split(" ")[0]),
		cell: key.split(" ")[1]
	});
	return {
		...best.window,
		way
	};
}
/**
* The way on from a window as it is kept clear of furniture: all of it but the middles of the rooms that the heist asked
* for. Those need their tables and shelves to be known by, and every room keeps a lane from door to door besides.
*/
function roundStops(storeys, way) {
	const roomOf = ({ floor, cell }) => storeys.at(floor, cell);
	const ways = [[]];
	way.forEach((spot, i) => {
		const room = roomOf(spot);
		if (!(isRoom(room) && room.purpose !== void 0 && [way[i - 1], way[i + 1]].every((beside) => beside === void 0 || roomOf(beside) === room))) ways.at(-1).push(spot);
		else if (ways.at(-1).length > 0) ways.push([]);
	});
	return ways.filter((one) => one.length > 0);
}
/** Whether a balcony, or a stair up a wall, is at a place in the open on a floor. */
var isAtWalkway = ({ plan: { walkways } }, one, at) => walkways.some(({ kind, floor, sides }) => (kind === "outsideStair" ? one <= floor : one === floor) && sides.some(({ edge: [from, to] }) => {
	const along = direction(from, to);
	const s = Math.max(0, Math.min(distance(from, to), (at[0] - from[0]) * along[0] + (at[1] - from[1]) * along[1]));
	return Math.hypot(from[0] + along[0] * s - at[0], from[1] + along[1] * s - at[1]) < WALKWAY;
}));
var known$1 = /* @__PURE__ */ new WeakMap();
/** The piers that come down from the castle's bridges, storey by storey. */
function bridgePiersOf(storeys) {
	let piers = known$1.get(storeys);
	if (!piers) known$1.set(storeys, piers = [...piersUnder(storeys, storeys.plan.rooms.filter(({ kind }) => kind === "bridge"))]);
	return piers;
}
/** The plain wall under and beside a side of a high room, if it is one to climb. */
function wallBelow(storeys, roofs, floor, { from, to, length }, bridgePiers) {
	const along = direction(from, to);
	const inwards = leftOf$1(along);
	const place = (s, out) => [from[0] + along[0] * s - inwards[0] * out, from[1] + along[1] * s - inwards[1] * out];
	const isOpen = (one, at) => {
		const cell = storeys.cellAt(...at);
		return storeys.at(one, cell) === void 0 && !roofs.has(`${one} ${cell}`) && !isAtWalkway(storeys, one, at);
	};
	const piers = bridgePiers.map(({ at: [x, y], floor }) => ({
		floor,
		s: (x - from[0]) * along[0] + (y - from[1]) * along[1],
		out: -((x - from[0]) * inwards[0] + (y - from[1]) * inwards[1])
	})).filter(({ out }) => out > 0 && out < PIER_BEFORE.out);
	const hasAir = (one, s) => [
		.35,
		.8,
		1.2,
		1.6,
		2,
		AIR.least
	].every((out) => isOpen(one, place(s, out))) && !piers.some((pier) => pier.floor === one && Math.abs(pier.s - s) < PIER_BEFORE.aside);
	/** Whether there is wall on a floor so far along it, with air before it. */
	const isWall = (one, s) => {
		const inside = storeys.at(one, storeys.cellAt(...place(s, -HALF_WALL - .15)));
		return (inside === "solid" || isRoom(inside) && !inside.openToSky) && hasAir(one, s);
	};
	const middle = length / 2;
	if (!hasAir(floor, middle)) return void 0;
	let clear = 0;
	while (clear < CLEAR$2.most && floor - clear > 1 && isWall(floor - clear - 1, middle)) clear++;
	if (clear < CLEAR$2.least) return void 0;
	const floors = Array.from({ length: CLEAR$2.least + 1 }, (_, i) => floor - i);
	let air = AIR.most;
	for (const one of floors) for (let out = AIR.step; out < air; out += AIR.step) if (!isOpen(one, place(middle, out))) air = out;
	if (air < AIR.least) return void 0;
	const view = Math.max(...[-1, 1].map((way) => {
		let far = 0;
		while (far < VIEW && isOpen(floor - 1, place(middle + way * far * .8, AIR.least + far * .6))) far++;
		return far;
	}));
	const reach = (way) => {
		let s = middle;
		while (Math.abs(s + way * WIDE.step - middle) <= WIDE.most / 2 + 1 && hasAir(floor, s + way * WIDE.step) && floors.slice(1).every((one) => isWall(one, s + way * WIDE.step))) s += way * WIDE.step;
		return s;
	};
	const [near, end] = [reach(-1) + ENDS$1, reach(1) - ENDS$1];
	if (end - near < WIDE.least || Math.min(middle - near, end - middle) < BESIDE) return void 0;
	const isStanding = (there) => there === "solid" || isRoom(there) && there.kind !== "courtyard";
	let bare = CLEAR$2.least;
	const isBare = (one) => {
		for (let s = near; s <= end; s += WIDE.step) if ([.35, .8].some((out) => {
			const cell = storeys.cellAt(...place(s, out));
			return isStanding(storeys.at(one, cell)) || roofs.has(`${one} ${cell}`);
		})) return false;
		return true;
	};
	while (bare < clear && isBare(floor - bare - 1)) bare++;
	return {
		clear,
		air,
		view,
		wall: {
			from: place(near, 0),
			to: place(end, 0),
			low: (floor - 1 - bare) * FLOOR$3,
			high: floor * FLOOR$3
		}
	};
}
/** Whether a side of a cell is right under the window that is climbed to: there is no other window in that part of the wall. */
function isUnderIt(storeys, { cell, side, floor: top, wall: { low } }, floor, { from, to }) {
	const own = storeys.cells.get(cell).sides[side];
	const middle = ([ax, ay], [bx, by]) => [(ax + bx) / 2, (ay + by) / 2];
	return floor < top && floor * FLOOR$3 > low && distance(middle(from, to), middle(own.from, own.to)) < .3;
}
/** Whether something that goes from one place in plan to another, between two heights, stands before the wall that is climbed or its window. */
function isBeforeClimb({ wall }, from, to, low, high) {
	if (high <= wall.low || low >= wall.high) return false;
	const along = direction(wall.from, wall.to);
	const inwards = leftOf$1(along);
	const length = distance(wall.from, wall.to);
	return [
		0,
		.25,
		.5,
		.75,
		1
	].some((share) => {
		const [dx, dy] = [from[0] + (to[0] - from[0]) * share - wall.from[0], from[1] + (to[1] - from[1]) * share - wall.from[1]];
		const [s, out] = [dx * along[0] + dy * along[1], -(dx * inwards[0] + dy * inwards[1])];
		return s > -.4 && s < length + .4 && out > -.1 && out < AIR.most;
	});
}
// ../edsaperia/castle/src/castle/clockFace.ts
/** The least width of wall for it, and what is left of that at each end. */
var LEAST_SIDE$1 = 1.6;
var ENDS = .07;
function chooseClockFace(storeys, climbed) {
	const { plan, cells } = storeys;
	const tower = hasClock(plan.recipe) && plan.rooms.find(({ rises }) => rises);
	if (!tower) return void 0;
	const [gx, gy] = plan.gate.inward;
	const floor = tower.floor + tower.floorsHigh + tower.rises - 2;
	let [best, worth] = [void 0, -1e400];
	for (const cell of tower.cells) cells.get(cell).sides.forEach(({ from, to, length, beyond }, side) => {
		const isClear = [floor, floor + 1].every((one) => {
			const own = storeys.standing(one, cell, cells.get(cell).sides[side]);
			return own.kind === "wall" && !own.opening && !isBuilt(storeys.at(one, beyond));
		});
		if (length < LEAST_SIDE$1 || !isClear || climbed?.room === tower.id && climbed.cell === cell && climbed.side === side) return;
		const [dx, dy] = direction(from, to);
		const out = [dy, -dx];
		const seen = -(out[0] * gx + out[1] * gy);
		if (seen <= worth + 1e-6) return;
		const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
		[best, worth] = [{
			room: tower.id,
			cell,
			side,
			floor,
			at: [
				middle[0] + out[0] * HALF_WALL,
				middle[1] + out[1] * HALF_WALL,
				floor * FLOOR$3
			],
			out,
			radius: length / 2 - ENDS
		}, seen];
	});
	return best;
}
var isBehindFace = (face, floor, cell, side) => face.cell === cell && face.side === side && (floor === face.floor || floor === face.floor + 1);
// ../edsaperia/castle/src/castle/cloisters.ts
/** The arches of cloisters that are no way through: each has a low wall in it. */
var cloisterArches = (storeys) => storeys.plan.rooms.filter(({ kind }) => kind === "cloister").flatMap((walk) => walk.cells.flatMap((cell) => storeys.cells.get(cell).sides.flatMap(({ from, to, beyond, length }) => {
	const there = storeys.at(1, beyond);
	return beyond && isRoom(there) && there.kind === "courtyard" && length > 1.5 && !storeys.opening(1, cell, beyond) ? [{
		floor: 1,
		between: [cell, beyond],
		edge: [from, to],
		way: "cloisterArch",
		kind: "open arch"
	}] : [];
})));
/** Over the low wall in each of those arches, a slender column in the middle. */
function buildArchColumns({ storeys, inRoom }) {
	for (const { floor, kind, between: [one], edge: [p, q] } of storeys.grilles) {
		if (kind !== "open arch") continue;
		const { sill, top } = wayThrough("cloisterArch", Math.hypot(q[0] - p[0], q[1] - p[1]));
		const [base, high] = [(floor - 1) * FLOOR$3 + sill, top - sill];
		pier(inRoom(storeys.at(floor, one).id), "Carved stone", {
			at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
			from: 0,
			to: 2 * Math.PI
		}, base, [
			[.075, 0],
			[.075, .05],
			[.045, .1],
			[.045, high - .42],
			[.09, high - .3],
			[.09, high - .24],
			[.03, high + .02]
		]);
	}
}
metres(.5), metres(.16), metres(.36), metres(.14);
/** It goes on so far past the middle of each window; and its corbels are about so far from each other. */
var PAST = metres(.6);
metres(1.2), metres(.24), metres(.08);
/** Kept clear of banners and string courses: so far over it, and under it. */
var CLEAR$1 = {
	over: 1.3,
	under: .35
};
/**
* The ledges that Fox's ways go by, one for each way: round the first door on it that has one, where nothing is in the way of
* it. The way on from the window that is climbed to is known only now, and is taken in place of the plan's. `isFree` says whether
* a wall can have a window.
*/
function chooseLedges(storeys, sill, climbTo, isFree) {
	const { plan } = storeys;
	const { stops = [], ways = [] } = plan.critical ?? {};
	const isClimber = (id) => climbTo !== void 0 && stops.some(({ asked }) => asked.id === id && asked.wayIn === "by a window");
	const roomsOf = (way) => way.flatMap(({ floor, cell }) => {
		const room = storeys.at(floor, cell);
		return isRoom(room) ? [room.id] : [];
	}).filter((room, i, all) => room !== all[i - 1]);
	const chosen = [];
	for (const way of ways) {
		if (!way.asked.kinds?.includes("balanced")) continue;
		const rooms = isClimber(way.asked.from) ? roomsOf(climbTo.way) : way.given ? way.rooms : [];
		const found = rooms.slice(1).map((room, i) => [rooms[i], room]).flatMap(([a, b]) => (plan.passages ?? []).filter(({ past, from, to }) => past && (from.room === a && to.room === b || from.room === b && to.room === a)));
		for (const passage of found) {
			if (chosen.some((one) => one.passage === passage.id)) break;
			const ledge = ledgeOf(passage);
			if (ledge) {
				chosen.push(ledge);
				break;
			}
		}
	}
	return chosen;
	function ledgeOf(passage) {
		const [one, other] = [passage.from, passage.to].map(({ room, floor, cell }, i) => {
			const [x, y] = passage.line[i ? passage.line.length - 1 : 0];
			const { sides } = storeys.cells.get(cell);
			const side = sides.map(({ from, to }, k) => ({
				k,
				at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
			})).sort((a, b) => distance(a.at, [x, y]) - distance(b.at, [x, y]))[0];
			const own = storeys.at(floor, cell);
			if (!isRoom(own) || !isFree(own, cell, side.k)) return void 0;
			const inwards = leftOf$1(direction(sides[side.k].from, sides[side.k].to));
			return {
				room,
				cell,
				side: side.k,
				at: side.at,
				out: [-inwards[0], -inwards[1]]
			};
		});
		if (!one || !other) return void 0;
		const { floor } = passage.from;
		const foot = (floor - 1) * FLOOR$3 + sill;
		return {
			passage: passage.id,
			floor,
			foot,
			ends: [one, other],
			out: one.out
		};
	}
}
/** The wall along it, which nothing hangs on: seen from the open, which is on its left. */
function wallAt({ foot, ends: [{ at: one }, { at: other }], out }) {
	const along = direction(one, other);
	const [a, b] = [[one[0] - along[0] * PAST, one[1] - along[1] * PAST], [other[0] + along[0] * PAST, other[1] + along[1] * PAST]];
	const left = leftOf$1(along);
	const [from, to] = left[0] * out[0] + left[1] * out[1] > 0 ? [a, b] : [b, a];
	return {
		from: [...from],
		to: [...to],
		low: foot - CLEAR$1.under,
		high: foot + CLEAR$1.over
	};
}
/** Whether something that goes from one place in plan to another, between two heights, would stand on a ledge or before it. */
var isBeforeLedge = (ledge, from, to, low, high) => {
	const { from: a, to: b, ...own } = wallAt(ledge);
	return isBeforeClimb({ wall: {
		from: b,
		to: a,
		...own
	} }, from, to, low, high);
};
// ../edsaperia/castle/src/guards/navigation.ts
/** Floors are 2 apart: 4 m. */
var heightOf = (floor) => (floor - 1) * 2;
/** The rooms a stair runs through: they are walked only along their stairs. */
var STAIR_ROOMS = /* @__PURE__ */ new Set(["stairTower", "straightStair"]);
/** How far from a spiral stair's middle it is walked: the castle's route checks walk it here. */
var SPIRAL_RADIUS = .65;
/** How far out from the middle of a light well's cell to its corners it is walked round. */
var ROUND_WELL = .83;
/** The same for a court's cell that an outside stair stands in, and how far along each open side of it one can pass. */
var ROUND_STAIR = .6;
var PAST_STAIR = [
	.2,
	.35,
	.65,
	.8
];
var Builder = class {
	graph = {
		x: [],
		y: [],
		height: [],
		floor: [],
		kind: [],
		cell: [],
		room: [],
		roomKind: [],
		next: []
	};
	cells = /* @__PURE__ */ new Map();
	ways = /* @__PURE__ */ new Map();
	add(at, height, floor, kind, room, cell = "") {
		const g = this.graph;
		g.x.push(at[0]);
		g.y.push(at[1]);
		g.height.push(height);
		g.floor.push(floor);
		g.kind.push(kind);
		g.cell.push(cell);
		g.room.push(room?.id ?? "");
		g.roomKind.push(room?.kind ?? "");
		g.next.push([]);
		return g.x.length - 1;
	}
	join(a, b) {
		if (a === b || this.graph.next[a].includes(b)) return;
		this.graph.next[a].push(b);
		this.graph.next[b].push(a);
	}
	/** The middle of a way between two cells, made once. */
	way(floor, edge, height = heightOf(floor)) {
		const at = [(edge[0][0] + edge[1][0]) / 2, (edge[0][1] + edge[1][1]) / 2];
		const key = `${floor} ${at[0].toFixed(3)} ${at[1].toFixed(3)}`;
		let id = this.ways.get(key);
		if (id === void 0) this.ways.set(key, id = this.add(at, height, floor, "way"));
		return id;
	}
};
var middleOf$1 = ([[ax, ay], [bx, by]]) => [(ax + bx) / 2, (ay + by) / 2];
/** The graph's place in a doorway: on a floor, with its middle there; or -1. */
var placeAt = (graph, floor, x, y) => graph.kind.findIndex((kind, id) => kind === "way" && graph.floor[id] === floor && Math.hypot(graph.x[id] - x, graph.y[id] - y) < .01);
/** The graph of a castle's floor plan, with each open stairwell as one room, as `Storeys` has it. */
function buildNavGraph(storeys) {
	const { plan } = storeys;
	const b = new Builder();
	const centre = (cell) => storeys.cells.get(cell).centre;
	const roomAt = (floor, cell) => {
		const filling = storeys.at(floor, cell);
		return typeof filling === "object" ? filling : void 0;
	};
	/** The height of the floor in a cell: in a sunken hall further down, and on the steps into one where the steps say. */
	const floorOf = (floor, cell) => {
		const sunken = floor === 1 ? storeys.sunken.get(cell) : void 0;
		return sunken?.steps ? NaN : heightOf(floor) - (sunken?.depth ?? 0);
	};
	const landings = new Set(plan.stairwells.flatMap(({ landings: own, from }) => own.map((cell, i) => `${from + i} ${cell}`)));
	const wells = new Set(plan.stairwells.flatMap(({ cells }) => cells));
	const lightWells = new Map((plan.underground?.lightWells ?? []).map(({ cell, at }) => [cell, storeys.cells.get(cell).cell.outline.map(([x, y]) => ({
		corner: [x, y],
		id: b.add([at[0] + (x - at[0]) * ROUND_WELL, at[1] + (y - at[1]) * ROUND_WELL], heightOf(1), 1, "round")
	}))]));
	for (const corners of lightWells.values()) corners.forEach(({ id }, i) => b.join(id, corners[(i + 1) % corners.length].id));
	for (const room of plan.rooms) {
		if (STAIR_ROOMS.has(room.kind)) continue;
		for (const cell of room.cells) {
			if (wells.has(cell) && room.kind === "stairwell") continue;
			if (room.floor === 1 && lightWells.has(cell)) continue;
			b.cells.set(`${room.floor} ${cell}`, b.add(centre(cell), floorOf(room.floor, cell), room.floor, "cell", room, cell));
		}
	}
	for (const key of landings) {
		const [floor, cell] = [Number(key.split(" ")[0]), key.split(" ")[1]];
		const room = roomAt(floor, cell);
		if (room) b.cells.set(key, b.add(centre(cell), heightOf(floor), floor, "cell", room, cell));
	}
	for (const { floor, between: [one, other], edge } of plan.openings) {
		const [p, q] = [b.cells.get(`${floor} ${one}`), b.cells.get(`${floor} ${other}`)];
		const round = floor === 1 ? [one, other].flatMap((cell) => lightWells.get(cell) ?? []) : [];
		if (round.length > 0) {
			const way = b.way(floor, edge);
			for (const { corner, id } of round) if (edge.some((at) => Math.hypot(at[0] - corner[0], at[1] - corner[1]) < 1e-6)) b.join(id, way);
			for (const place of [p, q]) if (place !== void 0) b.join(way, place);
			continue;
		}
		if (p === void 0 || q === void 0) continue;
		const [here, there] = [floorOf(floor, one), floorOf(floor, other)];
		const way = b.way(floor, edge, Number.isNaN(here) ? there : Number.isNaN(there) ? here : Math.max(here, there));
		b.join(p, way);
		b.join(way, q);
	}
	if (plan.recipe.frees) {
		const stairs = new Set(plan.walkways.filter(({ kind }) => kind === "outsideStair").flatMap(({ sides }) => sides.map(({ cell }) => cell)));
		const corners = new Map([...stairs].flatMap((cell) => {
			const middle = b.cells.get(`1 ${cell}`);
			if (middle === void 0) return [];
			const { centre: [cx, cy], cell: { outline } } = storeys.cells.get(cell);
			const round = outline.map(([x, y]) => b.add([cx + (x - cx) * ROUND_STAIR, cy + (y - cy) * ROUND_STAIR], heightOf(1), 1, "round"));
			round.forEach((id, i) => {
				b.join(id, round[(i + 1) % round.length]);
				b.join(id, middle);
			});
			return [[cell, [middle, ...round]]];
		}));
		const { x, y } = b.graph;
		for (const { floor, between, edge: [from, to] } of plan.openings) {
			if (floor !== 1 || !between.some((cell) => corners.has(cell))) continue;
			const ends = between.map((cell) => corners.get(cell) ?? [b.cells.get(`1 ${cell}`)].filter((id) => id !== void 0));
			const isDoor = ends.some((own) => own.length === 0);
			const ways = [b.way(1, [from, to]), ...(isDoor ? [] : PAST_STAIR).map((t) => b.add([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], heightOf(1), 1, "way"))];
			for (const way of ways) for (const own of ends) for (const id of own) if (Math.hypot(x[id] - x[way], y[id] - y[way]) < 1.2) b.join(id, way);
		}
	}
	const doorsOf = (floor, cells) => plan.openings.filter((opening) => opening.floor === floor && opening.between.filter((cell) => cells.includes(cell)).length === 1);
	/** A door of a stair, joined to the cell outside it. Undefined where that cell is no place to stand. */
	const door = (floor, cells) => doorsOf(floor, cells).flatMap(({ between, edge }) => {
		const outside = b.cells.get(`${floor} ${between.find((cell) => !cells.includes(cell))}`);
		if (outside === void 0) return [];
		const way = b.way(floor, edge);
		b.join(way, outside);
		return [{
			way,
			edge
		}];
	});
	for (const { kind, room: roomId, bottom, top, over } of plan.stairs) {
		const room = plan.rooms.find(({ id }) => id === roomId) ?? roomAt(bottom.floor, bottom.cell);
		if (kind === "flight") {
			const [from, to] = [b.cells.get(`${bottom.floor} ${bottom.cell}`), b.cells.get(`${top.floor} ${top.cell}`)];
			if (from === void 0 || to === void 0) continue;
			[
				from,
				...over.map((cell, k) => b.add(centre(cell), k === 1 ? heightOf(bottom.floor) + 1 : NaN, bottom.floor, "stair", room)),
				to
			].forEach((id, k, all) => {
				if (k > 0) b.join(all[k - 1], id);
			});
			continue;
		}
		const cells = room?.cells ?? [bottom.cell];
		const [feet, heads] = [door(bottom.floor, cells), door(top.floor, cells)];
		if (kind === "straight") {
			const middle = plan.openings.find((opening) => opening.floor === bottom.floor && opening.between.every((cell) => cells.includes(cell)));
			const half = middle && b.add([(middle.edge[0][0] + middle.edge[1][0]) / 2, (middle.edge[0][1] + middle.edge[1][1]) / 2], NaN, bottom.floor, "stair", room);
			for (const foot of feet) for (const head of heads) if (half === void 0) b.join(foot.way, head.way);
			else {
				b.join(foot.way, half);
				b.join(half, head.way);
			}
			continue;
		}
		const [x, y] = centre(bottom.cell);
		for (const foot of feet) {
			const [dx, dy] = [(foot.edge[0][0] + foot.edge[1][0]) / 2, (foot.edge[0][1] + foot.edge[1][1]) / 2];
			const start = Exact.atan2(dy - y, dx - x);
			const ring = Array.from({ length: 9 }, (_, k) => {
				const angle = start + k * Math.PI / 4;
				return b.add([x + SPIRAL_RADIUS * Exact.cos(angle), y + SPIRAL_RADIUS * Exact.sin(angle)], NaN, bottom.floor, "stair", room);
			});
			[foot.way, ...ring].forEach((id, k, all) => {
				if (k > 0) b.join(all[k - 1], id);
			});
			for (const head of heads) b.join(ring[8], head.way);
		}
	}
	const { dungeon, gate } = plan;
	const atGate = b.cells.get(`${gate.floor} ${gate.cell}`);
	const cameTo = (own) => {
		const places = own === void 0 ? [] : b.graph.room.flatMap((room, id) => room === own ? [id] : []);
		return atGate !== void 0 && places.length ? {
			gate: atGate,
			places
		} : void 0;
	};
	const [inJail, inVault] = [cameTo(dungeon?.room), cameTo(plan.strongroom?.room)];
	const jail = {
		...inJail && { jail: inJail },
		...inVault && { vault: inVault }
	};
	const walled = plan.walledUp && placeAt(b.graph, plan.walledUp.floor, ...middleOf$1(plan.walledUp.edge));
	const strong = plan.strongroom && placeAt(b.graph, plan.strongroom.floor, ...middleOf$1(plan.strongroom.edge));
	const wall = {
		...walled === void 0 || walled < 0 ? {} : { walled },
		...strong === void 0 || strong < 0 ? {} : { strong }
	};
	if (!plan.passages?.length) return {
		...b.graph,
		...jail,
		...wall
	};
	const passages = plan.passages.flatMap(({ id, kind, from, to, line }) => {
		const ends = [from, to].map(({ floor, cell }) => b.cells.get(`${floor} ${cell}`));
		if (ends[0] === void 0 || ends[1] === void 0) return [];
		return [{
			id,
			kind,
			places: line.map(([x, y, height]) => b.add([x, y], height, Math.max(1, Math.round(height / 2) + 1), "passage")),
			ends: [ends[0], ends[1]]
		}];
	});
	return {
		...b.graph,
		...jail,
		...wall,
		passages
	};
}
/** How far it is to walk from one place to the next, counting a climb as level ground. */
var stepLength = (graph, a, b) => Math.hypot(graph.x[a] - graph.x[b], graph.y[a] - graph.y[b]);
/** How far it is to walk from one place to every other within `limit`. */
function distancesFrom(graph, from, limit = 1e400) {
	const far = /* @__PURE__ */ new Map([[from, 0]]);
	const done = /* @__PURE__ */ new Set();
	const open = [from];
	while (open.length) {
		let best = 0;
		for (let i = 1; i < open.length; i++) if (far.get(open[i]) < far.get(open[best])) best = i;
		const at = open.splice(best, 1)[0];
		if (done.has(at)) continue;
		done.add(at);
		for (const next of graph.next[at]) {
			if (next === graph.walled) continue;
			const through = far.get(at) + stepLength(graph, at, next);
			if (through <= limit && through < (far.get(next) ?? 1e400)) {
				far.set(next, through);
				open.push(next);
			}
		}
	}
	return far;
}
// ../edsaperia/castle/src/castle/ropeway.ts
/** It is so long, from wall to wall; comes to each wall no more aslant than this (a cosine); and has air all along, looked at so often. */
var LONG$1 = {
	least: metres(5),
	most: metres(15),
	best: metres(10)
};
var SQUARE$1 = .7;
var STEP = .2;
/** No lower than this floor: the floor under it is open as well. */
var LOWEST = 2;
var LEAST_SIDE = .99;
/** Kept clear about each window: so far to each side of its middle, over its foot and under it. */
var CLEAR = {
	aside: .6,
	over: 1.3,
	under: .35
};
/** It saves at least so much of the walk, and that share of it. */
var SAVES = {
	least: metres(12),
	share: .12
};
var NOT_TO = /* @__PURE__ */ new Set([
	"stairTower",
	"straightStair",
	"stairwell",
	"bridge",
	"wallWalk",
	"courtyard",
	"cloister",
	"topRoom"
]);
/** `isFree` says whether a wall can have a window. The window that is climbed to and those of the ledges are left as they are. */
function chooseRopeway(storeys, sill, climbTo, ledges, isFree) {
	const { plan } = storeys;
	const { stops = [], ways = [] } = plan.critical ?? {};
	const whoAt = (i) => (stops[i]?.asked)?.who;
	const strung = stops.findIndex(({ asked, given }, i) => given && !asked.wayIn && whoAt(i) === "bat");
	if (strung < 0) return void 0;
	const roundAt = (i) => stops[i].asked.round ?? 0;
	const wants = new Set(ways.flatMap(({ asked }) => asked.kinds?.includes("balanced") ? [asked.to] : []));
	const later = stops.flatMap((stop, i) => {
		if (!stop.given || i <= strung || whoAt(i) !== "fox" || !wants.has(stop.asked.id)) return [];
		const isNewRound = roundAt(i - 1) !== roundAt(i);
		return stops.slice(0, i).flatMap((one, k) => one.given && (isNewRound ? !one.asked.wayIn && roundAt(k) === roundAt(i - 1) : whoAt(k) === "fox") ? [one.room] : []).reverse().map((from, skips) => ({
			from,
			to: stop.room,
			skips
		}));
	}).sort((one, other) => one.skips - other.skips);
	if (!later.length) return void 0;
	const graph = buildNavGraph(storeys);
	const placeOf = new Map(graph.cell.flatMap((cell, id) => graph.kind[id] === "cell" ? [[`${graph.room[id]} ${cell}`, id]] : []));
	const placeIn = (room) => graph.room.findIndex((own, id) => own === room && graph.next[id].length > 0);
	const isAir = (floor, cell) => {
		if (cell === void 0) return true;
		const room = storeys.at(floor, cell);
		return room !== "solid" && (!isRoom(room) || room.openToSky && room.kind !== "wallWalk" && room.kind !== "bridge");
	};
	const isTaken = (floor, cell, side) => climbTo?.cell === cell && climbTo.side === side || ledges.some((ledge) => ledge.floor === floor && ledge.ends.some((end) => end.cell === cell && end.side === side));
	const walls = plan.rooms.filter((room) => room.floor >= LOWEST && !room.openToSky && !NOT_TO.has(room.kind)).flatMap((room) => room.cells.flatMap((cell) => {
		const { sides, centre } = storeys.cells.get(cell);
		const place = placeOf.get(`${room.id} ${cell}`);
		return place === void 0 ? [] : sides.flatMap(({ from, to, length, beyond }, side) => {
			if (length < LEAST_SIDE || !isAir(room.floor, beyond) || !isAir(room.floor - 1, beyond) || isTaken(room.floor, cell, side) || !isFree(room, cell, side)) return [];
			const at = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
			let out = [(to[1] - from[1]) / length, (from[0] - to[0]) / length];
			if (out[0] * (at[0] - centre[0]) + out[1] * (at[1] - centre[1]) < 0) out = [-out[0], -out[1]];
			return [{
				room,
				cell,
				side,
				at,
				out,
				place
			}];
		});
	}));
	const isOpen = (one, other, long) => {
		const { floor } = one.room;
		for (let far = .3; far < long - .3; far += STEP) {
			const k = far / long;
			const cell = cellAt(plan.floors[0].cuts, storeys.cells, one.at[0] + (other.at[0] - one.at[0]) * k, one.at[1] + (other.at[1] - one.at[1]) * k);
			if (!isAir(floor, cell) || !isAir(floor - 1, cell)) return false;
		}
		return true;
	};
	for (const way of later) {
		const [from, to] = [placeIn(way.from), placeIn(way.to)];
		if (from < 0 || to < 0) continue;
		const [there, back] = [distancesFrom(graph, from), distancesFrom(graph, to)];
		const walked = there.get(to);
		if (walked === void 0) continue;
		const found = [];
		for (const one of walls) for (const other of walls) {
			if (one.room === other.room || one.room.floor !== other.room.floor) continue;
			const [dx, dy] = [other.at[0] - one.at[0], other.at[1] - one.at[1]];
			const long = Math.hypot(dx, dy);
			if (long < LONG$1.least || long > LONG$1.most) continue;
			if (one.out[0] * dx + one.out[1] * dy < SQUARE$1 * long || other.out[0] * dx + other.out[1] * dy > -.7 * long) continue;
			const way = (there.get(one.place) ?? 1e400) + long + (back.get(other.place) ?? 1e400);
			if (walked - way >= Math.max(SAVES.least, walked * SAVES.share)) found.push({
				one,
				other,
				long,
				way,
				worth: way + Math.abs(long - LONG$1.best) * 2
			});
		}
		const best = found.sort((a, b) => a.worth - b.worth || (a.one.cell < b.one.cell ? -1 : 1)).find(({ one, other, long }) => isOpen(one, other, long));
		if (!best) continue;
		const { floor } = best.one.room;
		const up = (floor - 1) * FLOOR$3;
		const ends = [best.one, best.other].map(({ room, cell, side, at, out }) => ({
			room: room.id,
			cell,
			side,
			at,
			out
		}));
		const line = ends.map(({ at, out }) => [
			at[0] + out[0] * .3,
			at[1] + out[1] * .3,
			up
		]);
		return {
			passage: {
				id: `rope ${floor} ${ends[0].cell} ${ends[1].cell}`,
				kind: "balanced",
				called: "our rope",
				from: {
					room: ends[0].room,
					floor,
					cell: ends[0].cell
				},
				to: {
					room: ends[1].room,
					floor,
					cell: ends[1].cell
				},
				line
			},
			floor,
			foot: up + sill,
			ends,
			walked,
			saved: walked - best.way
		};
	}
}
metres(1.2);
/** Gives a plan the passage, once: whoever goes by it finds it there as any other. */
function addRopeway(plan, { passage }) {
	plan.passages = [...(plan.passages ?? []).filter(({ called }) => called !== passage.called), passage];
}
/** The wall about each window, which nothing hangs on, and no buttress stands before: seen from the open, which is on its left. */
var wallsBy = ({ foot, ends }) => ends.map(({ at: [x, y], out: [ox, oy] }) => ({
	from: [x - oy * CLEAR.aside, y + ox * CLEAR.aside],
	to: [x + oy * CLEAR.aside, y - ox * CLEAR.aside],
	low: foot - CLEAR.under,
	high: foot + CLEAR.over
}));
/** Whether something that goes from one place in plan to another, between two heights, would stand before a window of it. */
var isBeforeRopeway = (ropeway, from, to, low, high) => wallsBy(ropeway).some(({ from: a, to: b, ...own }) => isBeforeClimb({ wall: {
	from: b,
	to: a,
	...own
} }, from, to, low, high));
// ../edsaperia/castle/src/castle/daylight.ts
/** What still gets to the darkest corner, as a share of the sky's light outside. */
var DARKEST$1 = .03;
var STRENGTH = .75;
/** How much of a room's light goes on through a way to the next. */
var PASSED_ON = .8;
/** What a source gives to a small face, as a share of its own brightness. */
function from(source, place, normal) {
	const { at, inward, area } = source;
	const dx = at[0] - place[0];
	const dy = at[1] - place[1];
	const dz = at[2] - place[2];
	const square = dx * dx + dy * dy + dz * dz + .15;
	const distance = Math.sqrt(square);
	const facing = normal ? Math.max(0, (dx * normal[0] + dy * normal[1] + dz * normal[2]) / distance) * .8 + .2 : .7;
	const shining = Math.max(0, (source.isOverhead ? dz : -(dx * inward[0] + dy * inward[1])) / distance) * .8 + .2;
	return STRENGTH * area * facing * shining / (square + area);
}
/**
* Writes each corner's light. The first two numbers are the room's own, from 1 (0 is the open air), low byte first: its
* lamps are looked up by it. The third is lamplight that comes from other rooms, and the last the sky's. A room among the
* `shades` has only that share of both, whatever they come in by: somebody sleeps there (sleepers.ts).
*/
function bakeLight(rooms, numberOf, sources, ways, lamps, shades = /* @__PURE__ */ new Map()) {
	const lampsIn = /* @__PURE__ */ new Map();
	for (const lamp of lamps) if (lamp.room) lampsIn.set(lamp.room, [...lampsIn.get(lamp.room) ?? [], lamp]);
	const skyAt = (room, place) => (sources.get(room) ?? []).reduce((sum, source) => sum + from(source, place, null), 0);
	const lampAt = (room, place) => (lampsIn.get(room) ?? []).reduce((sum, { light, strength }) => sum + strength / ((light[0] - place[0]) ** 2 + (light[1] - place[1]) ** 2 + (light[2] - place[2]) ** 2 + .6), 0);
	/** Light that comes in from the rooms beside each room: the sky's and the lamps'. */
	const passed = /* @__PURE__ */ new Map();
	for (const way of ways) {
		const back = {
			...way,
			inward: [-way.inward[0], -way.inward[1]]
		};
		for (const [into, other, source] of [[
			way.rooms[0],
			way.rooms[1],
			way
		], [
			way.rooms[1],
			way.rooms[0],
			back
		]]) {
			const [sky, lamp] = [PASSED_ON * skyAt(other, way.at), PASSED_ON * lampAt(other, way.at)];
			if (sky < .02 && lamp < .02) continue;
			if (!passed.has(into)) passed.set(into, []);
			passed.get(into).push({
				source,
				sky,
				lamp
			});
		}
	}
	for (const [room, meshes] of rooms) {
		const [own, others, number, shade] = [
			sources.get(room) ?? [],
			passed.get(room) ?? [],
			numberOf(room),
			shades.get(room) ?? 1
		];
		for (const { positions, normals, light } of meshes) for (let i = 0; i < positions.length / 3; i++) {
			const place = [
				positions[i * 3],
				-positions[i * 3 + 2],
				positions[i * 3 + 1]
			];
			const normal = [
				normals[i * 4] / 127,
				-normals[i * 4 + 2] / 127,
				normals[i * 4 + 1] / 127
			];
			let sky = DARKEST$1;
			let lamp = 0;
			for (const source of own) sky += from(source, place, normal);
			for (const other of others) {
				const share = from(other.source, place, normal);
				sky += share * other.sky;
				lamp += share * other.lamp;
			}
			light[i * 4] = number & 255;
			light[i * 4 + 1] = number >> 8;
			light[i * 4 + 2] = Math.round(255 * Math.min(1, lamp * shade));
			light[i * 4 + 3] = Math.round(255 * Math.min(1, sky * shade));
		}
	}
}
// ../edsaperia/castle/src/castle/feature.ts
/** Writes a feature down, with its name and what it makes checked against each other. */
var feature = (own) => own;
// ../edsaperia/castle/src/castle/features/bridgePiers.ts
var bridgePiers = feature({
	name: "bridge piers",
	make(castle) {
		const { storeys, drawnBridges } = castle;
		const rooms = storeys.plan.rooms.map((room) => room.kind === "bridge" ? {
			...room,
			cells: room.cells.filter((cell) => !isTimber(drawnBridges, room.floor, cell))
		} : room);
		for (const { at, floor } of piersUnder(storeys, rooms, (below, cell) => castle.undersideAt(below, cell) !== void 0)) {
			if (floor === 1) castle.standOnGround(at);
			pier(castle.outsideAt(at), "Carved stone", {
				at,
				from: 0,
				to: 2 * Math.PI
			}, (floor - 1) * FLOOR$3, plainPier(PIER, floor === 1 ? -footAt(storeys, at) : 0, FLOOR$3, true));
		}
	}
});
// ../edsaperia/castle/src/castle/walkways.ts
/** The stone of a deck, and the moulding at its edge. */
var DEEP$1 = .14;
var LIP = .03;
/** Brackets under a deck: how thick, how far down the wall and how far out they go. */
var BRACKET = {
	thick: .15,
	down: .36,
	out: .52
};
/** No step is higher than this: 20 cm. */
var RISER = .1;
/** The middle of a balustrade, in from its deck's edge. */
var RAIL_IN = .08;
var POST_HALF = .065;
/** How far a stair's stone goes into the ground. */
var GROUND_FOOTING = .6;
/** Two posts nearer than this are one. */
var SAME_POST = .12;
function addPost({ posts }, room, at, facing) {
	if (!posts.some((post) => post.room === room && Math.hypot(post.at[0] - at[0], post.at[1] - at[1], post.at[2] - at[2]) < SAME_POST)) posts.push({
		room,
		at,
		facing
	});
}
/** A bay between two places, with a post at each. */
function guardBay(rails, room, from, to) {
	const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const n = leftOf$1(direction([from[0], from[1]], [to[0], to[1]]));
	for (const at of [from, to]) addPost(rails, room, at, Exact.atan2(n[1], n[0]));
	const at = (share) => [
		0,
		1,
		2
	].map((k) => from[k] + (to[k] - from[k]) * share);
	rails.bays.push({
		room,
		from: at(POST_HALF / length),
		to: at(1 - POST_HALF / length)
	});
}
/** Whether a wall stands across the end of a walkway, for its balustrade to end at. */
function isClosed(storeys, { floor, sides, isRing }, atEnd) {
	if (isRing) return false;
	const { cell, edge: [from, to] } = sides[atEnd ? sides.length - 1 : 0];
	const at = atEnd ? to : from;
	const isAt = ([x, y]) => Math.hypot(x - at[0], y - at[1]) < 1e-6;
	const next = storeys.cells.get(cell).sides.find((side) => isAt(atEnd ? side.from : side.to));
	return storeys.standing(floor, cell, next).kind === "wall";
}
/** How its deck lies: one level piece along each side, or a stair's. */
var deckOf = (walkway) => walkway.kind === "outsideStair" ? stairDeck(walkway).pieces : walkway.sides.map(({ edge: [[px, py], [qx, qy]] }, side) => ({
	side,
	from: 0,
	to: Math.hypot(qx - px, qy - py),
	low: (walkway.floor - 1) * FLOOR$3,
	high: (walkway.floor - 1) * FLOOR$3
}));
function buildWalkway(maker, rails, room, storeys, walkway) {
	const { sides, isRing, kind, floor } = walkway;
	const isStair = kind === "outsideStair";
	const count = sides.length;
	const frames = sides.map(({ edge: [p, q] }) => frameOf$1(p, q, 0));
	const lengths = frames.map(({ length }) => length);
	const slant = (i, j) => {
		const [[ax, ay], [bx, by]] = [i, j].map((k) => direction(...sides[(k + count) % count].edge));
		return Exact.tan(Exact.atan2(ax * by - ay * bx, ax * bx + ay * by) / 2);
	};
	/** How much shorter a side is at its start and its end, for each unit out from the wall, where it meets the next. */
	const mitres = sides.map((_, i) => [i > 0 || isRing ? slant(i - 1, i) : 0, i < count - 1 || isRing ? slant(i, i + 1) : 0]);
	/** Where a place along a side comes to, so far out: at a corner it moves along to where the next side meets it. */
	const within = (i, along, out) => {
		const [start, end] = [out * mitres[i][0], lengths[i] - out * mitres[i][1]];
		return along < 1e-6 ? start : along > lengths[i] - 1e-6 ? end : Math.min(end, Math.max(start, along));
	};
	const pieces = deckOf(walkway);
	const footing = sides.some(({ edge: [p, q] }) => [p, q].some((at) => storeys.isOverRoom(at, .8))) ? OVER_ROOM : GROUND_FOOTING;
	for (const { side: i, from, to, low, high } of pieces) {
		const { at } = frames[i];
		const w = WALKWAY_REACH;
		const place = (along, out, z) => at(within(i, along, out), out, z);
		/** A level stretch of the deck, and the stone under its edge down to some height. */
		const tread = (a, b, z, foot) => {
			maker.face(isStair ? "Carved stone" : "Flagstone floor", [
				place(a, 0, z),
				place(b, 0, z),
				place(b, w, z),
				place(a, w, z)
			]);
			if (isStair) {
				maker.face("Ashlar wall", [
					place(b, w, foot),
					place(a, w, foot),
					place(a, w, z),
					place(b, w, z)
				]);
				return;
			}
			maker.face("Carved stone", [
				place(b, w + LIP, z - .07),
				place(a, w + LIP, z - .07),
				place(a, w + LIP, z),
				place(b, w + LIP, z)
			]);
			maker.face("Carved stone", [
				place(a, w, z),
				place(b, w, z),
				place(b, w + LIP, z),
				place(a, w + LIP, z)
			]);
			maker.face("Carved stone", [
				place(b, w - LIP, z - DEEP$1),
				place(a, w - LIP, z - DEEP$1),
				place(a, w + LIP, z - .07),
				place(b, w + LIP, z - .07)
			]);
			maker.face("Carved stone", [
				place(b, 0, z - DEEP$1),
				place(a, 0, z - DEEP$1),
				place(a, w - LIP, z - DEEP$1),
				place(b, w - LIP, z - DEEP$1)
			]);
		};
		if (Math.abs(high - low) < 1e-6) tread(from, to, low, -footing);
		else {
			const steps = Math.round(Math.abs(high - low) / RISER);
			const [up, deep] = [(high - low) / steps, (to - from) / steps];
			for (let k = 0; k < steps; k++) {
				const [a, b] = [from + k * deep, from + (k + 1) * deep];
				const top = up > 0 ? low + (k + 1) * up : low + k * up;
				tread(a, b, top, -footing);
				const [nose, below] = up > 0 ? [a, top - up] : [b, top + up];
				const riser = [
					at(nose, 0, below),
					at(nose, w, below),
					at(nose, w, top),
					at(nose, 0, top)
				];
				maker.face("Carved stone", up > 0 ? riser.reverse() : riser);
			}
		}
	}
	const [startClosed, endClosed] = [isClosed(storeys, walkway, false), isClosed(storeys, walkway, true)];
	const heightAt = (i, along) => {
		const on = pieces.filter(({ side, from, to }) => side === i && along > from - 1e-6 && along < to + 1e-6);
		return on.length === 0 ? void 0 : Math.max(...on.map(({ from, to, low, high }) => low + (high - low) * Math.min(1, Math.max(0, (along - from) / (to - from)))));
	};
	if (!isRing) for (const [i, along, atEnd] of [[
		0,
		0,
		false
	], [
		count - 1,
		lengths[count - 1],
		true
	]]) {
		const z = heightAt(i, along);
		if (z === void 0 || z < 1e-6 || (atEnd ? endClosed : startClosed)) continue;
		const { at } = frames[i];
		const foot = isStair ? -footing : z - DEEP$1;
		const face = [
			at(along, 0, foot),
			at(along, WALKWAY_REACH, foot),
			at(along, WALKWAY_REACH, z),
			at(along, 0, z)
		];
		maker.face(isStair ? "Ashlar wall" : "Carved stone", atEnd ? face : face.reverse());
		if (isStair) continue;
		const lip = [
			at(along, WALKWAY_REACH - LIP, z - DEEP$1),
			at(along, WALKWAY_REACH + LIP, z - .07),
			at(along, WALKWAY_REACH + LIP, z),
			at(along, WALKWAY_REACH, z)
		];
		maker.face("Carved stone", atEnd ? lip : lip.reverse());
	}
	if (!isStair) for (const [i, length] of lengths.entries()) {
		const { at } = frames[i];
		const z = (floor - 1) * FLOOR$3;
		const [first, last] = [Math.max(0, mitres[i][0]) * BRACKET.out + .27, length - Math.max(0, mitres[i][1]) * BRACKET.out - .27];
		for (const s of last - first > .7 ? [first, last] : [(first + last) / 2]) {
			const [a, b] = [s - BRACKET.thick / 2, s + BRACKET.thick / 2];
			const top = z - DEEP$1;
			const line = [
				[HALF_WALL, top - BRACKET.down],
				[HALF_WALL + .09, top - BRACKET.down + .03],
				[HALF_WALL + .16, top - .2],
				[HALF_WALL + .27, top - .11],
				[BRACKET.out, top - .08],
				[BRACKET.out, top]
			];
			line.slice(1).forEach(([out, up], k) => {
				const [r, y] = line[k];
				maker.face("Carved stone", [
					at(b, r, y),
					at(a, r, y),
					at(a, out, up),
					at(b, out, up)
				]);
				if (out - r < 1e-6) return;
				maker.face("Carved stone", [
					at(a, out, up),
					at(a, r, y),
					at(a, r, top),
					at(a, out, top)
				]);
				maker.face("Carved stone", [
					at(b, r, y),
					at(b, out, up),
					at(b, out, top),
					at(b, r, top)
				]);
			});
		}
	}
	const rail = WALKWAY_REACH - RAIL_IN;
	const spots = sides.map((_, i) => {
		const [start, end] = [mitres[i][0] * rail, lengths[i] - mitres[i][1] * rail];
		const stops = [i === 0 && !isRing ? startClosed ? HALF_WALL : RAIL_IN : start, i === count - 1 && !isRing ? lengths[i] - (endClosed ? HALF_WALL : RAIL_IN) : end];
		for (const { side, from, to } of isStair ? pieces : []) if (side === i) {
			for (const along of [from, to]) if (along > stops[0] + .3 && along < stops[1] - .3 && !stops.some((one) => Math.abs(one - along) < .05)) stops.push(along);
		}
		return stops.sort((a, b) => a - b).map((along) => ({
			i,
			along
		}));
	});
	const stand = (i, along, out, z) => {
		const n = leftOf$1(direction(...sides[i].edge));
		addPost(rails, room, frames[i].at(along, out, z), Exact.atan2(n[1], n[0]));
	};
	spots.forEach((stops, i) => {
		stops.slice(1).forEach(({ along: b }, k) => {
			const a = stops[k].along;
			const middle = heightAt(i, (a + b) / 2);
			if (middle === void 0 || middle < 1e-6) return;
			const [low, high] = [a, b].map((along) => {
				const inner = along + (along === a ? .02 : -.02);
				return heightAt(i, inner) ?? middle;
			});
			const isWall = [k === 0 && i === 0 && startClosed, k === stops.length - 2 && i === count - 1 && endClosed];
			if (!isWall[0]) stand(i, a, rail, low);
			if (!isWall[1]) stand(i, b, rail, high);
			const [from, to] = [a + (isWall[0] ? 0 : POST_HALF), b - (isWall[1] ? 0 : POST_HALF)];
			const at = (along) => low + (high - low) * (along - a) / (b - a);
			if (to - from > .1) rails.bays.push({
				room,
				from: frames[i].at(from, rail, at(from)),
				to: frames[i].at(to, rail, at(to))
			});
		});
	});
	if (!isRing) for (const [i, along, closed] of [[
		0,
		RAIL_IN,
		startClosed
	], [
		count - 1,
		lengths[count - 1] - RAIL_IN,
		endClosed
	]]) {
		const z = heightAt(i, along);
		const isFoot = isStair && i === 0 === walkway.footFirst && (count > 1 || along === RAIL_IN === walkway.footFirst);
		if (closed || z === void 0 || z < 1e-6 || isFoot) continue;
		rails.bays.push({
			room,
			from: frames[i].at(along, HALF_WALL, z),
			to: frames[i].at(along, rail - POST_HALF, z)
		});
	}
}
/** A rail and a plinth: half as wide as this, and from one height to another over the foot of the balustrade. */
var RAIL = {
	half: .05,
	from: PARAPET$1 - .06,
	to: PARAPET$1
};
var PLINTH = {
	half: .042,
	from: 0,
	to: .045
};
/** Balusters stand about this far apart, middle to middle. */
var APART$1 = .155;
/** The rails, plinths and posts of the balustrades, as part of the stone round them. `makerFor` is given a room and a place. */
function buildBalustrades({ bays, posts }, makerFor) {
	for (const { room, from, to } of bays) {
		const maker = makerFor(room, [from[0], from[1]]);
		const n = leftOf$1(direction([from[0], from[1]], [to[0], to[1]]));
		const at = ([x, y, z], aside, up) => [
			x + n[0] * aside,
			y + n[1] * aside,
			z + up
		];
		for (const { half, from: low, to: high } of [RAIL, PLINTH]) {
			maker.face("Carved stone", [
				at(to, half, low),
				at(from, half, low),
				at(from, half, high),
				at(to, half, high)
			]);
			maker.face("Carved stone", [
				at(from, -half, low),
				at(to, -half, low),
				at(to, -half, high),
				at(from, -half, high)
			]);
			maker.face("Carved stone", [
				at(from, -half, high),
				at(to, -half, high),
				at(to, half, high),
				at(from, half, high)
			]);
			if (low > 0) maker.face("Carved stone", [
				at(from, half, low),
				at(to, half, low),
				at(to, -half, low),
				at(from, -half, low)
			]);
		}
	}
	for (const { room, at: [x, y, z], facing } of posts) {
		const maker = makerFor(room, [x, y]);
		const [c, s] = [Exact.cos(facing), Exact.sin(facing)];
		const ring = (half, up) => [
			[-1, -1],
			[1, -1],
			[1, 1],
			[-1, 1]
		].map(([a, b]) => [
			x + (a * c - b * s) * half,
			y + (a * s + b * c) * half,
			z + up
		]);
		const top = PARAPET$1 + .07;
		const rings = [
			ring(POST_HALF * 1.2, 0),
			ring(POST_HALF * 1.2, .06),
			ring(POST_HALF, .06),
			ring(POST_HALF, top - .045),
			ring(POST_HALF * 1.3, top - .045),
			ring(POST_HALF * 1.3, top),
			ring(.001, top)
		];
		rings.slice(1).forEach((upper, j) => rings[j].forEach((p, i) => maker.face("Carved stone", [
			p,
			rings[j][(i + 1) % 4],
			upper[(i + 1) % 4],
			upper[i]
		])));
		pier(maker, "Carved stone", {
			at: [x, y],
			from: 0,
			to: 2 * Math.PI
		}, z + top, [
			[.025, 0],
			[.055, .04],
			[.04, .09],
			[0, .11]
		]);
	}
}
/** The balusters of all balustrades, for them to be drawn at once. All are the same one. */
function balustersOf({ bays }) {
	if (bays.length === 0) return {
		models: [],
		pieces: []
	};
	const length = RAIL.from - PLINTH.to;
	const pieces = bays.flatMap(({ room, from, to }) => {
		const count = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / APART$1));
		const n = leftOf$1(direction([from[0], from[1]], [to[0], to[1]]));
		return Array.from({ length: count }, (_, k) => {
			const share = (k + .5) / count;
			const [x, y, z] = [
				0,
				1,
				2
			].map((i) => from[i] + (to[i] - from[i]) * share);
			return {
				model: 0,
				room,
				at: [
					x,
					y,
					z + PLINTH.to
				],
				facing: Exact.atan2(n[1], n[0]),
				block: null
			};
		});
	});
	return {
		models: [{
			kind: "Baluster",
			width: .112,
			length,
			version: 0,
			railing: {
				kind: "baluster",
				hasBase: false,
				way: null
			}
		}],
		pieces
	};
}
/** The share of bridges with a balustrade. */
var BALUSTRADES = .6;
/** In a castle with walkways, some of the bridges within its walls have a balustrade in place of battlements. The walls keep theirs. */
var hasBalustrade = ({ recipe }, chance, here) => isRoom(here) && here.kind === "bridge" && recipe.walkways !== "none" && chance(`balustrade ${here.id}`) < BALUSTRADES;
/** Those balustrades. Their posts are the round ones that stand wherever low walls end or turn. */
var bridgeRails = (storeys, chance, bridges = []) => storeys.plan.rooms.filter((room) => hasBalustrade(storeys.plan, chance, room)).flatMap(({ floor, cells }) => cells.filter((id) => !isTimber(bridges, floor, id)).flatMap((id) => storeys.cells.get(id).sides.flatMap((side) => {
	if (["clear", "wall"].includes(storeys.standing(floor, id, side).kind)) return [];
	const { at } = frameOf$1(side.from, side.to, (floor - 1) * FLOOR$3);
	return [{
		room: "",
		from: at(.01, PARAPET_THICKNESS / 2, 0),
		to: at(side.length - .01, PARAPET_THICKNESS / 2, 0)
	}];
})));
/** What tells one side of a cell on a floor from another, whichever of the two cells beside it is asked. */
var alongKey = (floor, [px, py], [qx, qy]) => `${floor} ${pointKey([(px + qx) / 2, (py + qy) / 2])}`;
/** The walls that walkways run along, where nothing else may be. */
function alongWalkways({ walkways }) {
	const stairs = walkways.filter(({ kind }) => kind === "outsideStair").flatMap(({ sides }) => sides);
	const stairCells = new Set(stairs.map(({ cell }) => cell));
	const stairSides = new Set(stairs.map(({ edge: [p, q] }) => alongKey(0, p, q)));
	const taken = new Set(walkways.flatMap(({ kind, floor, sides }) => sides.flatMap(({ edge: [p, q] }) => Array.from({ length: kind === "outsideStair" ? floor : 1 }, (_, i) => alongKey(floor - i, p, q)))));
	const isTaken = (floor, from, to) => taken.has(alongKey(floor, from, to));
	const sideOf = (storeys, cell, side) => storeys.cells.get(cell).sides[side];
	const isAlong = (storeys, floor, cell, side) => {
		const { from, to } = sideOf(storeys, cell, side);
		return isTaken(floor, from, to);
	};
	return {
		/** Whether a walkway runs along a side on a floor, or a stair stands against it. */
		isTaken,
		isAlong,
		/** The same, and for a wall in the lowest storey, whether a stair stands close before it. */
		isBehind: (storeys, floor, cell, side) => isAlong(storeys, floor, cell, side) || floor === 1 && [cell, sideOf(storeys, cell, side).beyond].some((id) => id !== void 0 && stairCells.has(id)),
		/** Whether an outside stair stands against the other face of a wall. */
		isBehindStair: (floor, { from, to }) => isTaken(floor, from, to) && stairSides.has(alongKey(0, from, to)),
		/** Whether an outside stair stands in a cell, or in one next to it. */
		isByStair: (storeys, cell) => [cell, ...storeys.cells.get(cell).sides.map(({ beyond }) => beyond)].some((id) => id !== void 0 && stairCells.has(id))
	};
}
// ../edsaperia/castle/src/castle/outerWalls.ts
var wallKey = (floor, cell, side) => `${floor} ${cell} ${side}`;
/** What a wall's mouldings take round a hole. */
var MOULDING = .07;
function outerWalls({ plan, storeys, roofs, windows, blind }) {
	const walls = /* @__PURE__ */ new Map();
	const { isTaken } = alongWalkways(plan);
	/** The hole of a closed way that leads nowhere, which is known from one side of its wall. */
	const blindHole = (floor, id, i, from, beyond) => {
		const own = blind.get(blindKey(floor, id, i));
		if (own || beyond === void 0) return own?.hole;
		const other = storeys.cells.get(beyond).sides.findIndex((side) => side.beyond === id && pointKey(side.to) === pointKey(from));
		return blind.get(blindKey(floor, beyond, other))?.hole;
	};
	const add = (floor, { id }, i, { from, to, length, beyond }) => {
		const base = (floor - 1) * FLOOR$3;
		const here = storeys.at(floor, id);
		const over = storeys.at(floor + 1, id);
		if (over !== void 0 && over !== here) return;
		if (isTaken(floor, from, to)) return;
		let low = floor === 1 ? -.05 : base;
		const roof = roofs.get(`${floor} ${id}`);
		if (roof) {
			if (roof.kind !== "pitched") return;
			low = base + Math.max(0, ...roof.rim, roof.middle);
		}
		if (!storeys.isInside(id)) low = Math.max(low, wallCoveredTo(plan, from, to, true));
		const along = direction(from, to);
		const out = leftOf$1(along);
		if (floor === 1 && isUnderEntrance(plan, (from[0] + to[0]) / 2 + out[0] * .4, (from[1] + to[1]) / 2 + out[1] * .4, 0)) return;
		const high = base + FLOOR$3;
		if (low > high - .3) return;
		const holes = [];
		const stand = storeys.standing(floor, id, storeys.cells.get(id).sides[i]);
		const hole = stand.kind === "wall" && stand.opening ? wayThrough(stand.opening, length) : blindHole(floor, id, i, from, beyond);
		if (hole) holes.push({
			from: (length - hole.width) / 2 - MOULDING,
			to: (length + hole.width) / 2 + MOULDING,
			low: base,
			high: base + hole.top + MOULDING
		});
		walls.set(wallKey(floor, id, i), {
			floor,
			cell: id,
			side: i,
			from,
			to,
			length,
			along,
			out,
			low,
			high,
			isTop: !isBuilt(storeys.at(floor + 1, beyond)),
			holes,
			sills: []
		});
	};
	for (let floor = 1; floor <= storeys.highest; floor++) for (const cell of storeys.cells.values()) {
		const here = storeys.at(floor, cell.id);
		if (here === "solid" || isIndoors(here) || storeys.isOverChannel(cell.id)) continue;
		cell.sides.forEach((side, i) => {
			if (storeys.standing(floor, cell.id, side).kind === "wall") add(floor, cell, i, side);
		});
	}
	for (const { cell, side, foot, top, width } of windows) {
		const { from, beyond } = storeys.cells.get(cell).sides[side];
		if (beyond === void 0) continue;
		const i = storeys.cells.get(beyond).sides.findIndex((other) => other.beyond === cell && pointKey(other.to) === pointKey(from));
		for (let floor = Math.floor(foot / FLOOR$3) + 1; (floor - 1) * FLOOR$3 < top; floor++) {
			const wall = walls.get(wallKey(floor, beyond, i));
			if (!wall) continue;
			wall.holes.push({
				from: (wall.length - width) / 2 - MOULDING,
				to: (wall.length + width) / 2 + MOULDING,
				low: foot - MOULDING,
				high: top + MOULDING
			});
			if (foot >= wall.high - FLOOR$3) wall.sills.push({
				at: wall.length / 2,
				width,
				height: foot
			});
		}
	}
	return walls;
}
/** Whether a wall's foot is on the ground, in the open or in a court. */
var isOnGround = (wall, castle) => {
	const here = castle.storeys.at(1, wall.cell);
	return wall.floor === 1 && wall.low <= 0 && (here === void 0 || isRoom(here) && here.kind === "courtyard");
};
// ../edsaperia/castle/src/castle/buttresses.ts
/** How wide they are, and how wide a flying buttress's arch is. */
var BUTTRESS_WIDTH = .26;
var FLYER_WIDTH = .18;
/** How far out from the wall's face the stages of a buttress stand, from the bottom up, and the lowest of one where people pass in a space one cell wide. */
var REACH$1 = {
	low: .42,
	high: .2,
	inNarrows: .24
};
/** Left between a buttress and what stands in the open, such as railings, for the player to pass (0.25 wide). */
var PASSING = .32;
/** A flying buttress's pier: from its corner to its near side and its far side, against a wall and standing free, and half its width. The round post where low walls end, 0.15 in radius, is inside it. */
var PIER_SIDES = {
	against: [-.17, .42],
	free: [-.21, .21],
	on: [-.17, .26]
};
var PIER_HALF = .16;
/** An arch leaves its pier this high over the deck, well over the player's head (0.875), and at least this high over a roof. */
var SPRINGING = 1.15;
var OVER_ROOF = .45;
/** From its springing to its top at the wall, and how thick it is there. */
var RISE = 1.8;
var THICK = .3;
/** A second arch over the first, against the tallest walls. */
var SECOND = 1.9;
/** Of a pinnacle: from the top of its pier to its point. */
var PINNACLE_HIGH = 1;
/** Past the battlements before the pinnacle starts. */
var PAST_BATTLEMENTS = .72;
/** Room left under a wall's ledge, and under a balcony's brackets. */
var UNDER_TOP = {
	ledge: LEDGE$3.deep + .08,
	other: .65
};
/**
* The shares of the runs of wall that have them, by what they stand on: `tall` is three storeys and more. Every run that
* is like another, as a symmetry's images are, goes the same way.
*/
var SHARES = {
	some: {
		flying: {
			land: 0,
			court: .4,
			walk: .65,
			bridge: .7,
			roof: .6
		},
		plain: {
			land: .35,
			court: .25,
			walk: .3,
			bridge: 0,
			roof: .4
		},
		tall: .6,
		pinnacles: .4,
		second: .6
	},
	many: {
		flying: {
			land: 0,
			court: .85,
			walk: 1,
			bridge: 1,
			roof: 1
		},
		plain: {
			land: .85,
			court: .6,
			walk: .6,
			bridge: 0,
			roof: .85
		},
		tall: 1,
		pinnacles: .5,
		second: .8
	}
};
var move = ([x, y], [dx, dy], by) => [x + dx * by, y + dy * by];
var dot = (a, b) => a[0] * b[0] + a[1] * b[1];
var wayKey = ([x, y]) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
var jointKey = (at, out) => `${pointKey(at)} ${wayKey(out)}`;
/** Every place for a buttress: the parts of each line up a wall that are bare from something to stand on up to a top. */
function jointsOf(castle) {
	const { storeys, roofs, plan } = castle;
	const { isByStair } = alongWalkways(plan);
	const walls = [...outerWalls(castle).values()].filter(({ length }) => length > 1.5);
	const starting = new Map(walls.map((wall) => [`${wall.floor} ${jointKey(wall.from, wall.out)}`, wall]));
	const lines = /* @__PURE__ */ new Map();
	const hasSpace = (left, right) => left.holes.every(({ to }) => left.length - to > .13) && right.holes.every(({ from }) => from > .13);
	for (const left of walls) {
		const right = starting.get(`${left.floor} ${jointKey(left.to, left.out)}`);
		if (!right || !hasSpace(left, right)) continue;
		const key = jointKey(left.to, left.out);
		lines.set(key, [...lines.get(key) ?? [], {
			left,
			right
		}]);
	}
	/** What there is to stand on at the foot of a storey, if it is the same on both sides. */
	const placeOf = ({ left, right }) => {
		const { floor } = left;
		const [one, other] = [left, right].map(({ cell }) => {
			const here = storeys.at(floor, cell);
			if (storeys.isOverChannel(cell) && floor === 1) return void 0;
			if (isRoom(here)) return isLanding(plan, floor, cell) ? void 0 : {
				courtyard: "court",
				wallWalk: "walk",
				bridge: "bridge"
			}[here.kind];
			if (here !== void 0) return void 0;
			return floor === 1 ? "land" : roofs.get(`${floor} ${cell}`)?.kind === "pitched" ? "roof" : void 0;
		});
		return one === other ? one : void 0;
	};
	const joints = [];
	for (const line of lines.values()) {
		line.sort((a, b) => a.left.floor - b.left.floor);
		let from = 0;
		line.forEach((one, i) => {
			const next = line[i + 1];
			if (next && next.left.floor === one.left.floor + 1 && Math.max(next.left.low, next.right.low) < one.left.high + .01) return;
			const part = line.slice(from, i + 1);
			from = i + 1;
			const place = placeOf(part[0]);
			const { left, right } = part[0];
			if (place === "court" && [left, right].some(({ cell }) => isByStair(storeys, cell))) return;
			if (!place || place !== "roof" && Math.max(left.low, right.low) > (left.floor - 1) * FLOOR$3 + .01) return;
			joints.push({
				at: left.to,
				out: left.out,
				along: left.along,
				storeys: part,
				place
			});
		});
	}
	return joints;
}
/** Joints side by side on one straight wall, that begin and end at the same floors. */
function runsOf(joints) {
	const like = /* @__PURE__ */ new Map();
	for (const joint of joints) {
		const { at, out, storeys, place } = joint;
		const key = `${wayKey(out)} ${Math.round(dot(at, out) * 100)} ${place} ${storeys[0].left.floor} ${storeys.length}`;
		like.set(key, [...like.get(key) ?? [], joint]);
	}
	return [...like.values()].flatMap((line) => {
		line.sort((a, b) => dot(a.at, a.along) - dot(b.at, b.along));
		const runs = [];
		line.forEach((joint, i) => {
			if (i > 0 && dot(joint.at, joint.along) - dot(line[i - 1].at, joint.along) < 1.8) runs.at(-1).push(joint);
			else runs.push([joint]);
		});
		return runs;
	});
}
/** What a run of wall has in common with its images in any symmetry about the castle's middle. */
function likeness(run) {
	const [first, last] = [run[0].at, run.at(-1).at];
	const middle = [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2];
	return `${run[0].place} ${run[0].storeys[0].left.floor} ${run[0].storeys.length} ${run.length} ${Math.hypot(...middle).toFixed(1)} ${Math.abs(dot(middle, run[0].out)).toFixed(1)}`;
}
var NONE = {
	plain: [],
	flying: []
};
function placeButtresses(castle) {
	const { plan, storeys, chance, roofs, undersideAt, made, climbTo, ledges, ropeway } = castle;
	if (plan.recipe.buttresses === "none") return NONE;
	const shares = SHARES[plan.recipe.buttresses];
	const joints = jointsOf(castle);
	const jointAt = new Map(joints.map((joint) => [`${joint.storeys.at(-1).left.floor} ${jointKey(joint.at, joint.out)}`, joint]));
	const inTheWay = [
		...made.doors.pieces,
		...made.railings.pieces,
		...made["light wells"].pieces
	].filter(({ room }) => room === "").flatMap((piece) => {
		const covered = doorFootprint(piece);
		return covered ? [{
			covered: {
				...covered,
				long: covered.long + PASSING,
				wide: covered.wide + PASSING
			},
			foot: piece.at[2]
		}] : [];
	});
	const lamps = made.lamps.filter(({ room }) => room === null);
	const isClear = (from, to, low, high) => {
		const own = strip(from, to, .17);
		return !(climbTo && isBeforeClimb(climbTo, from, to, low, high)) && !ledges.some((ledge) => isBeforeLedge(ledge, from, to, low, high)) && !(ropeway && isBeforeRopeway(ropeway, from, to, low, high)) && !inTheWay.some(({ covered, foot }) => foot > low - FLOOR$3 && foot < high && overlaps(own, covered)) && !lamps.some(({ at: [x, y, z] }) => z > low - .2 && z < high + .6 && overlaps(own, {
			at: [x, y],
			run: [1, 0],
			long: .16,
			wide: .16
		}));
	};
	/** Whether the open space before a wall is only one cell wide. */
	const isNarrow = ({ at, out, along, storeys: [{ left: { floor, cell } }], place }) => place !== "land" && place !== "roof" && [-.35, .35].some((aside) => storeys.at(floor, storeys.cellAt(...move(move(at, out, 2.06), along, aside))) !== storeys.at(floor, cell));
	/** One from this joint, if it has something to cross and a place for its pier. */
	const flyingFrom = ({ at, out, storeys: own, place }, hasSecond) => {
		const { floor, cell } = own[0].left;
		const other = own[0].right.cell;
		const between = storeys.cells.get(cell).sides.find(({ from, to, beyond }) => beyond === other && [from, to].some((p) => pointKey(p) === pointKey(at)));
		if (!between || between.length < 1.5 || storeys.standing(floor, cell, between).kind !== "clear") return void 0;
		const corner = pointKey(between.from) === pointKey(at) ? between.to : between.from;
		const deck = (floor - 1) * FLOOR$3;
		const last = own.at(-1).left;
		/** How high a roof there is at a corner. */
		const roofAt = (corner) => Math.max(0, ...[cell, other].map((id) => roofs.get(`${floor} ${id}`)?.rim[storeys.cells.get(id).sides.findIndex(({ from }) => pointKey(from) === pointKey(corner))] ?? 0));
		const first = deck + Math.max(SPRINGING, roofAt(corner) + OVER_ROOF, roofAt(at) + OVER_ROOF - 1.5);
		const highest = last.high - (last.isTop ? UNDER_TOP.ledge : UNDER_TOP.other);
		const flyers = [first, ...hasSecond ? [first + SECOND] : []].map((springing) => ({
			springing,
			head: springing + RISE
		})).filter(({ head }) => head <= highest);
		if (flyers.length === 0) return void 0;
		const top = flyers.at(-1).springing + RISE * .7 + .1;
		const span = Math.hypot(corner[0] - at[0], corner[1] - at[1]);
		if (!isClear(at, move(corner, out, .45), deck, top)) return void 0;
		const beyond = [-.35, .35].map((aside) => storeys.cellAt(...move(move(corner, out, .35), own[0].left.along, aside)));
		const isOpen = (up, id) => !isBuilt(storeys.at(up, id)) && !undersideAt(up, id);
		for (let up = floor; up <= Math.ceil((top + PINNACLE_HIGH) / FLOOR$3); up++) if (beyond.some((id) => !isOpen(up, id) || up > floor && storeys.at(up, id) !== void 0)) return void 0;
		const pier = (kind, foot) => ({
			at,
			out,
			place,
			span,
			deck,
			flyers,
			pier: {
				kind,
				foot,
				top
			}
		});
		if (floor === 1) {
			const court = storeys.at(1, cell);
			return place === "court" && beyond.every((id) => storeys.at(1, id) === court && !storeys.isOverChannel(id)) ? pier("free", 0) : void 0;
		}
		const isCarried = [cell, other].map((id) => isBuilt(storeys.at(floor - 1, id)));
		if (isCarried.every(Boolean)) {
			const under = jointAt.get(`${floor - 1} ${jointKey(corner, out)}`);
			if (!under || beyond.some((id) => storeys.at(floor, id) !== void 0)) return void 0;
			const foot = (under.storeys[0].left.floor - 1) * FLOOR$3;
			return isClear(corner, move(corner, out, .6), foot, deck) ? pier("against", foot) : void 0;
		}
		if (place !== "bridge" || isCarried.some(Boolean) || [cell, other].some((id) => undersideAt(floor - 1, id)) || beyond.some((id) => storeys.at(floor, id) !== void 0 || storeys.at(floor - 1, id) !== void 0)) return void 0;
		return pier("on", deck);
	};
	const [plain, flying] = [[], []];
	const used = /* @__PURE__ */ new Set();
	const runs = runsOf(joints);
	for (const run of runs) {
		const { place, storeys: own } = run[0];
		const name = likeness(run);
		if (own.length < 2 || chance(`flying buttresses ${name}`) >= shares.flying[place]) continue;
		const hasSecond = own.length > 2 && chance(`second flying buttresses ${name}`) < shares.second;
		for (const joint of run) {
			const made = flyingFrom(joint, hasSecond);
			if (!made) continue;
			flying.push(made);
			used.add(joint);
			if (made.pier.kind === "against") used.add(jointAt.get(`${joint.storeys[0].left.floor - 1} ${jointKey(move(joint.at, joint.out, made.span), joint.out)}`));
		}
	}
	for (const run of runs) {
		const { place, storeys: own } = run[0];
		const name = likeness(run);
		if (own.length < 2 && place !== "court" || chance(`buttresses ${name}`) >= Math.max(shares.plain[place], own.length > 2 && place !== "bridge" ? shares.tall : 0)) continue;
		const { isTop, high } = own.at(-1).left;
		const hasPinnacle = isTop && own.length > 1 && chance(`pinnacled buttresses ${name}`) < shares.pinnacles;
		const foot = (own[0].left.floor - 1) * FLOOR$3;
		const top = hasPinnacle ? high + PAST_BATTLEMENTS : high - (isTop ? UNDER_TOP.ledge : UNDER_TOP.other);
		const count = Math.min(3, own.length);
		for (const joint of run) {
			const { at, out } = joint;
			const low = isNarrow(joint) ? REACH$1.inNarrows : REACH$1.low;
			const stages = Array.from({ length: count }, (_, i) => count === 1 ? (low + REACH$1.high) / 2 : low + (REACH$1.high - low) * i / (count - 1));
			if (used.has(joint) || !isClear(at, move(at, out, HALF_WALL + low + .05), foot, top)) continue;
			if (hasPinnacle && joint.storeys.at(-1).right.isTop !== isTop) continue;
			plain.push({
				at,
				out,
				place,
				foot,
				top,
				stages,
				hasPinnacle
			});
		}
	}
	return {
		plain,
		flying
	};
}
var frameOf = ([x, y], [ox, oy]) => (out, aside, height) => [
	x + ox * out - oy * aside,
	y + oy * out + ox * aside,
	height
];
var STONE$1 = "Carved stone";
/** The two sides of something of one thickness, over an outline as [out, height] that runs anticlockwise with out to the right. */
function flanks(maker, at, half, outline) {
	maker.face(STONE$1, outline.map(([out, height]) => at(out, -half, height)));
	maker.face(STONE$1, [...outline].reverse().map(([out, height]) => at(out, half, height)));
}
/** A face across from one side to the other, along a line of the outline taken the same way round. */
var across = (maker, at, half, [o0, z0], [o1, z1]) => maker.face(STONE$1, [
	at(o0, -half, z0),
	at(o0, half, z0),
	at(o1, half, z1),
	at(o1, -half, z1)
]);
/** An upright block, closed at the top and underneath if asked. */
function block(maker, at, [near, far], half, low, high, { back = true, top = true, under = false } = {}) {
	flanks(maker, at, half, [
		[near, low],
		[far, low],
		[far, high],
		[near, high]
	]);
	across(maker, at, half, [far, low], [far, high]);
	if (back) across(maker, at, half, [near, high], [near, low]);
	if (top) across(maker, at, half, [far, high], [near, high]);
	if (under) across(maker, at, half, [near, low], [far, low]);
}
/** A square stone point on a moulded cap, square to the wall. */
function pinnacleOn(maker, at, middle, half, base) {
	block(maker, at, [middle - half - .035, middle + half + .035], half + .035, base, base + .07, { under: true });
	const foot = base + .07;
	const ring = [
		[-1, -1],
		[1, -1],
		[1, 1],
		[-1, 1]
	].map(([a, b]) => at(middle + a * half, b * half, foot));
	const point = at(middle, 0, base + PINNACLE_HIGH);
	ring.forEach((p, i) => maker.face(STONE$1, [
		p,
		ring[(i + 1) % 4],
		point
	]));
}
/** What stands on a roof goes this far into it. */
var ON_ROOF = .02;
/** The stages of a buttress from its foot up, each set back over a sloping ledge, from just inside the wall's face. `footing` is how far it goes on down. */
function stagesUp(maker, at, half, reaches, foot, top, footing, endsIn) {
	const back = HALF_WALL - .02;
	const low = foot - footing;
	const plinth = foot + .24;
	block(maker, at, [back, HALF_WALL + reaches[0] + .05], half + .04, low, plinth, { back: false });
	const each = (top - plinth) / reaches.length;
	reaches.forEach((reach, i) => {
		const [far, from, to] = [
			HALF_WALL + reach,
			plinth + each * i,
			plinth + each * (i + 1)
		];
		const isLast = i === reaches.length - 1;
		const next = isLast ? endsIn === "flat" ? far : back : HALF_WALL + reaches[i + 1];
		const slope = Math.min(each * .6, (far - next) * 1.5);
		flanks(maker, at, half, slope > 0 ? [
			[back, from],
			[far, from],
			[far, to - slope],
			[next, to],
			...next > back ? [[back, to]] : []
		] : [
			[back, from],
			[far, from],
			[far, to],
			[back, to]
		]);
		across(maker, at, half, [far, from], [far, to - slope]);
		if (slope > 0) across(maker, at, half, [far, to - slope], [next, to]);
		if (isLast && endsIn === "flat") across(maker, at, half, [far, to], [back, to]);
	});
}
var STEPS$2 = 8;
/** Half an arch: its underside a quarter of an ellipse, upright at the pier and level at the wall, and its top a straight slope with a coping. */
function flyerStone(maker, at, far, { springing, head }) {
	const near = HALF_WALL - .02;
	const rise = head - THICK - springing;
	const topAt = (share) => springing + (head - springing) * (.7 + .3 * share);
	const line = Array.from({ length: 9 }, (_, i) => {
		const turn = i / STEPS$2 * (Math.PI / 2);
		const share = 1 - Exact.cos(turn);
		return {
			out: far + (near - far) * share,
			under: springing + rise * Exact.sin(turn),
			top: topAt(share)
		};
	});
	const half = FLYER_WIDTH / 2;
	line.slice(1).forEach((b, i) => {
		const a = line[i];
		flanks(maker, at, half, [
			[b.out, b.under],
			[a.out, a.under],
			[a.out, a.top],
			[b.out, b.top]
		]);
		across(maker, at, half, [b.out, b.under], [a.out, a.under]);
	});
	const [low, high] = [topAt(0), topAt(1)];
	const wide = .125;
	flanks(maker, at, wide, [
		[near, high - .03],
		[far, low - .03],
		[far, low + .05],
		[near, high + .05]
	]);
	across(maker, at, wide, [far, low + .05], [near, high + .05]);
	across(maker, at, wide, [near, high - .03], [far, low - .03]);
}
function buildButtress(maker, { at: [x, y], out, place, foot, top, stages, hasPinnacle }, footing = FOOTING$1) {
	const at = frameOf([x, y], out);
	stagesUp(maker, at, BUTTRESS_WIDTH / 2, stages, foot, top, foot === 0 && place !== "roof" ? footing : ON_ROOF, hasPinnacle ? "flat" : "slope");
	if (hasPinnacle) pinnacleOn(maker, at, HALF_WALL + stages.at(-1) / 2 - .01, stages.at(-1) / 2 + .01, top);
}
function buildFlyingButtress(maker, { at: [x, y], out, span, deck, flyers, pier: { kind, foot, top } }, footing = FOOTING$1) {
	const at = frameOf([x, y], out);
	const [near, far] = PIER_SIDES[kind].map((side) => span + side);
	const half = PIER_HALF;
	for (const flyer of flyers) flyerStone(maker, at, near + .01, flyer);
	if (kind === "free") {
		block(maker, at, [near - .05, far + .05], .21000000000000002, -footing, .3);
		block(maker, at, [near, far], half, .3, top, { top: false });
	} else {
		const under = kind === "on" ? deck - .02 : deck;
		block(maker, at, [near, far], half, under, top, { top: false });
		if (kind === "on") {
			const outline = [
				[span, deck - .6],
				[far, deck - .02],
				[span, deck - .02]
			];
			flanks(maker, at, half, outline);
			across(maker, at, half, outline[0], outline[1]);
		} else {
			const reach = PIER_SIDES.against[1] - HALF_WALL;
			const storeys = Math.max(1, Math.min(2, Math.round((deck - foot) / FLOOR$3)));
			stagesUp(maker, frameOf([x + out[0] * span, y + out[1] * span], out), half, Array.from({ length: storeys }, (_, i) => reach + .1 * (storeys - 1 - i)), foot, deck, foot === 0 ? footing : ON_ROOF, "flat");
		}
	}
	pinnacleOn(maker, at, (near + far) / 2, .15, top);
}
// ../edsaperia/castle/src/castle/features/buttresses.ts
var buttresses = feature({
	name: "buttresses",
	make(castle) {
		const { outsideAt, takeWall, standOnGround, storeys } = castle;
		const footingAt = ([x, y]) => storeys.isOverRoom([x, y], .6) ? OVER_ROOM : void 0;
		const placed = placeButtresses(castle);
		/** Keeps what hangs on a wall clear of a stretch about a place, from its one end to its other as seen from the open side, on its left. */
		const take = ([x, y], [ox, oy], low, high) => {
			const half = BUTTRESS_WIDTH / 2 + .13;
			takeWall({
				from: [x - oy * half, y + ox * half],
				to: [x + oy * half, y - ox * half],
				low,
				high
			});
		};
		for (const one of placed.plain) {
			const { at, out, foot, top } = one;
			buildButtress(outsideAt(at), one, footingAt(at));
			take(at, out, foot, top);
			if (foot === 0) standOnGround([at[0] + out[0] * .3, at[1] + out[1] * .3]);
		}
		for (const one of placed.flying) {
			const { at, out, span, flyers, pier } = one;
			const corner = [at[0] + out[0] * span, at[1] + out[1] * span];
			buildFlyingButtress(outsideAt([at[0] + out[0] * span * .75, at[1] + out[1] * span * .75]), one, footingAt(corner));
			take(at, out, flyers[0].springing, flyers.at(-1).head);
			if (pier.kind === "against") take(corner, out, pier.foot, pier.top);
			if (pier.kind !== "on" && pier.foot === 0) standOnGround(pier.kind === "free" ? corner : [corner[0] + out[0] * .3, corner[1] + out[1] * .3]);
		}
		return placed;
	}
});
// ../edsaperia/castle/src/castle/features/corbelledTowers.ts
var corbelledTowers = feature({
	name: "corbelled towers",
	vaults({ storeys }) {
		const { plan } = storeys;
		const found = [];
		for (const tower of plan.towers) {
			if (!tower.standsOn) continue;
			const floor = tower.from - 1;
			const { rows, as, bs } = rowsOf(storeys, tower.stem);
			const base = (floor - 1) * FLOOR$3;
			const facets = corbelFacets(rows, as, bs, Math.SQRT2 * H, base + .35, base + FLOOR$3 - .12);
			found.push({
				floor,
				cells: tower.cells.filter((id) => !isBuilt(storeys.at(floor, id)) && isBuilt(storeys.at(tower.from, id))),
				facets
			});
		}
		return found;
	}
});
// ../edsaperia/castle/src/castle/roofs.ts
/** How steeply roofs rise, and the highest a pitched roof gets: under the next floor, so that nothing above is touched. */
var PITCH = .95;
var HIGHEST = 1.8;
/** The highest floor of a cell with anything on it, or 0. */
function topOf(storeys, cell) {
	for (let floor = storeys.highest; floor > 0; floor--) if (storeys.at(floor, cell) !== void 0) return floor;
	return 0;
}
/**
* Bare solid storeys on top of octagons that stand out from what is beside them, as [floor, cell], so that towers rise
* clear of the roofs. The top room's middle gets one too, which marks it from afar.
*/
function raiseTowers(storeys, plan, chance) {
	const towers = [];
	const climbed = new Set(plan.climbingTower?.cells);
	const turret = plan.rooms.find(({ id }) => id === plan.climbingTower?.stair)?.cells[0];
	for (const id of climbed) for (let i = 1; i <= (id === turret ? 2 : 1); i++) towers.push([plan.climbingTower.to + i, id]);
	const isTopRoom = (cell) => plan.rooms.some(({ kind, cells }) => kind === "topRoom" && cells.includes(cell));
	for (const { id, cell, sides } of storeys.cells.values()) {
		const top = topOf(storeys, id);
		if (top === 0 || !isBuilt(storeys.at(top, id)) || climbed.has(id)) continue;
		if (isTopRoom(id)) {
			if (id === plan.crown.cell) towers.push([top + 1, id]);
			continue;
		}
		if (cell.shape !== "octagon") continue;
		const exposed = sides.filter(({ beyond }) => !isBuilt(storeys.at(top, beyond))).reduce((sum, { length }) => sum + length, 0);
		if (exposed < 3) continue;
		const extra = exposed > 5 && chance(`tower ${id}`) < .4 ? 2 : 1;
		for (let i = 1; i <= extra; i++) towers.push([top + i, id]);
	}
	return towers;
}
/** Every roof there is to build, by `floor cell`. */
function layOutRoofs(storeys, isBroken = () => false) {
	const roofs = /* @__PURE__ */ new Map();
	const bare = [];
	for (const id of storeys.cells.keys()) for (let floor = 1; floor <= storeys.highest; floor++) if (isBuilt(storeys.at(floor, id)) && storeys.at(floor + 1, id) === void 0) bare.push({
		floor: floor + 1,
		id
	});
	const isBare = new Set(bare.map(({ floor, id }) => `${floor} ${id}`));
	const hasSomethingAbove = (floor, id) => {
		for (let f = floor + 1; f <= storeys.highest; f++) if (storeys.at(f, id) !== void 0) return true;
		return false;
	};
	const isOctagonTop = (floor, id) => {
		const { cell, sides } = storeys.cells.get(id);
		if (hasSomethingAbove(floor, id) || !(cell.shape === "octagon" || cell.shape === "diamond")) return false;
		return sides.filter(({ beyond }) => !isBuilt(storeys.at(floor, beyond)) && !isBare.has(`${floor} ${beyond}`)).reduce((sum, { length }) => sum + length, 0) > 3;
	};
	const edgesByFloor = /* @__PURE__ */ new Map();
	const eaves = /* @__PURE__ */ new Map();
	for (const { floor, id } of bare) {
		const isEaves = storeys.cells.get(id).sides.map(({ beyond }) => {
			const there = storeys.at(floor, beyond);
			if (isRoom(there) && there.kind === "topRoom") return true;
			if (isBuilt(there)) return false;
			if (hasSomethingAbove(floor, id)) return true;
			return isRoom(there) || beyond === void 0 || !isBare.has(`${floor} ${beyond}`) || isOctagonTop(floor, beyond) || hasSomethingAbove(floor, beyond);
		});
		eaves.set(`${floor} ${id}`, isEaves);
		if (!edgesByFloor.has(floor)) edgesByFloor.set(floor, []);
		storeys.cells.get(id).sides.forEach(({ from, to }, i) => {
			if (isEaves[i]) edgesByFloor.get(floor).push([from, to]);
		});
	}
	const heightAt = (floor, [x, y]) => {
		let nearest = 1e400;
		for (const [[px, py], [qx, qy]] of edgesByFloor.get(floor)) {
			const [ex, ey] = [qx - px, qy - py];
			const k = Math.min(1, Math.max(0, ((x - px) * ex + (y - py) * ey) / (ex * ex + ey * ey)));
			nearest = Math.min(nearest, Math.hypot(x - px - ex * k, y - py - ey * k));
		}
		return Math.min(HIGHEST, nearest * PITCH);
	};
	for (const { floor, id } of bare) {
		const { sides, centre } = storeys.cells.get(id);
		const isLow = hasSomethingAbove(floor, id);
		const spire = isOctagonTop(floor, id);
		roofs.set(`${floor} ${id}`, {
			floor,
			cell: id,
			kind: spire ? isBroken(id) ? "broken" : "spire" : "pitched",
			edges: sides.map(({ beyond }) => storeys.at(floor, beyond) === void 0 && !isBare.has(`${floor} ${beyond}`)),
			rim: sides.map(({ from }) => isLow || spire ? 0 : heightAt(floor, from)),
			middle: isLow || spire ? 0 : heightAt(floor, centre)
		});
	}
	return roofs;
}
/** How far the upright end of a step in a roof stands back behind its own face, out of the plane of a wall's: 8 mm. */
var END_BACK = .004;
function pitchedRoof(maker, storeys, { floor, cell, rim, middle }) {
	const { sides, centre } = storeys.cells.get(cell);
	const base = (floor - 1) * FLOOR$3 + .02;
	const place = ([x, y], z) => [
		x,
		y,
		base + z
	];
	sides.forEach(({ from, to }, i) => {
		const corners = [
			place(centre, middle),
			place(from, rim[i]),
			place(to, rim[(i + 1) % rim.length])
		];
		const [ex, ey] = [to[0] - from[0], to[1] - from[1]];
		const across = ex * (centre[1] - from[1]) - ey * (centre[0] - from[0]);
		if (Math.abs(across) < 1e-6 * Math.hypot(ex, ey)) {
			const [nx, ny] = facing(corners);
			maker.face("Roof slates", corners.map(([x, y, z]) => [
				x - nx * END_BACK,
				y - ny * END_BACK,
				z
			]));
			return;
		}
		maker.face("Roof slates", corners);
	});
}
/** Which way an upright face looks, in plan, as `MeshMaker.face` turns its corners. */
function facing(corners) {
	let [nx, ny] = [0, 0];
	corners.forEach((p, i) => {
		const q = corners[(i + 1) % corners.length];
		nx += (p[1] - q[1]) * (p[2] + q[2]);
		ny += (p[2] - q[2]) * (p[0] + q[0]);
	});
	const length = Math.hypot(nx, ny) || 1;
	return [nx / length, ny / length];
}
/** `isMiddle` is for the one over the top room, which is the tallest. */
var spireShape = (cell, isMiddle, chance) => isMiddle ? {
	height: 4.6,
	inset: .12,
	hasPinnacles: false
} : {
	height: 2.6 + 1.4 * chance(`spire ${cell}`),
	inset: .34,
	hasPinnacles: chance(`pinnacles ${cell}`) < .5
};
/** How far out a spire goes at some heights, as shares of its foot and of its height. */
var SPIRE_PROFILE = [
	[1, 0],
	[.78, .12],
	[.4, .5],
	[.03, 1]
];
var PINNACLE = {
	size: .13,
	high: 9
};
/** A steep spire that flares at its foot, as the painting's pinnacles do, with a ball and a point at the top. */
function spire(maker, outline, centre, base, height, inset) {
	const foot = insetOutline(outline, inset);
	const ring = (share, z) => foot.map(([x, y]) => [
		centre[0] + (x - centre[0]) * share,
		centre[1] + (y - centre[1]) * share,
		base + z
	]);
	const rings = SPIRE_PROFILE.map(([share, up]) => ring(share, height * up));
	rings.slice(1).forEach((upper, j) => {
		const lower = rings[j];
		lower.forEach((p, i) => {
			const next = (i + 1) % lower.length;
			maker.face("Roof slates", [
				p,
				lower[next],
				upper[next],
				upper[i]
			]);
		});
	});
	finial(maker, [
		centre[0],
		centre[1],
		base + height - .04
	], .09);
}
/** A small gilded ball under a point. */
function finial(maker, [x, y, z], size) {
	const ring = [
		0,
		1,
		2,
		3
	].map((i) => [
		x + size * Exact.cos(i * Math.PI / 2),
		y + size * Exact.sin(i * Math.PI / 2),
		z + size
	]);
	ring.forEach((p, i) => {
		const q = ring[(i + 1) % 4];
		maker.face("Gilding", [
			p,
			q,
			[
				x,
				y,
				z + size * 4
			]
		]);
		maker.face("Gilding", [
			q,
			p,
			[
				x,
				y,
				z
			]
		]);
	});
}
/** A squat turret on a tower's corner. */
function pinnacle(maker, [x, y], base, size) {
	const ring = (r, z) => [
		0,
		1,
		2,
		3
	].map((i) => [
		x + r * Exact.cos((i + .5) * (Math.PI / 2)),
		y + r * Exact.sin((i + .5) * (Math.PI / 2)),
		base + z
	]);
	const rings = [
		ring(size, 0),
		ring(size, size * 4),
		ring(size * 1.35, size * 4.3),
		ring(size * .75, size * 5.3),
		ring(.01, size * PINNACLE.high)
	];
	rings.slice(1).forEach((upper, j) => rings[j].forEach((p, i) => {
		maker.face(j < 2 ? "Carved stone" : "Roof slates", [
			p,
			rings[j][(i + 1) % 4],
			upper[(i + 1) % 4],
			upper[i]
		]);
	}));
}
// ../edsaperia/castle/src/castle/entranceStone.ts
/** How far the stone goes into the ground. */
var FOOTING = .6;
/** Its own paving lies a little over the paving of the way to the gate. */
var PAVING = .02;
/** The gate's way through the castle's own wall, a hair wider than the castle draws it, for this stone to cover its edge. */
var GATE_WAY = {
	half: .64,
	springing: .82,
	top: 1.74
};
var DARK = "Wrought iron";
/** Half of a gatehouse's front between its towers, which hide its ends, and the ledge over its arch. */
var FRONT_ACROSS = 1.7;
var OVER_ARCH = .32;
/** How deep the ledges are over a gatehouse's arch and at a porch's eaves. */
var LEDGE$1 = .12;
/** An arch's line from the foot of its left side, over, and down to the foot of its right. */
function lineOf({ half, springing, top }, foot, stops = 6) {
	const rise = archStops(stops).map((k) => [-half + k * half, springing + archHeight(k * half, half, top - springing)]);
	return [
		[-half, foot],
		...rise,
		...rise.slice(0, -1).reverse().map(([u, z]) => [-u, z]),
		[half, foot]
	];
}
/** The same arch, wider all round. */
var wider = ({ half, springing, top }, by) => ({
	half: half + by,
	springing,
	top: top + by * 1.15
});
/** Cuts stone in a frame. Every face is seen from the side it is named for. */
var Mason = class Mason {
	maker;
	frame;
	constructor(maker, frame) {
		this.maker = maker;
		this.frame = frame;
	}
	at = (u, v, z) => {
		const [x, y] = outOfFrame(this.frame, u, v);
		return [
			x,
			y,
			z
		];
	};
	/** Another frame, with its middle at a place in this one, that looks out along an angle from `along`. */
	looking(u, v, angle) {
		const { along, out } = this.frame;
		const [cos, sin] = [Exact.cos(angle), Exact.sin(angle)];
		const facing = [along[0] * cos + out[0] * sin, along[1] * cos + out[1] * sin];
		return new Mason(this.maker, {
			at: outOfFrame(this.frame, u, v),
			out: facing,
			along: [facing[1], -facing[0]]
		});
	}
	face(material, corners) {
		this.maker.face(material, corners.map(([u, v, z]) => this.at(u, v, z)));
	}
	/** An upright face that looks out, or back with `isBack`. */
	front(material, [u0, u1], v, [z0, z1], isBack = false) {
		const [a, b] = isBack ? [u0, u1] : [u1, u0];
		if (u1 - u0 > 1e-6 && z1 - z0 > 1e-6) this.face(material, [
			[
				a,
				v,
				z0
			],
			[
				b,
				v,
				z0
			],
			[
				b,
				v,
				z1
			],
			[
				a,
				v,
				z1
			]
		]);
	}
	/** An upright face that looks along, to the way u grows, or the other way with `isBack`. */
	side(material, u, [v0, v1], [z0, z1], isBack = false) {
		const [a, b] = isBack ? [v1, v0] : [v0, v1];
		if (v1 - v0 > 1e-6 && z1 - z0 > 1e-6) this.face(material, [
			[
				u,
				a,
				z0
			],
			[
				u,
				b,
				z0
			],
			[
				u,
				b,
				z1
			],
			[
				u,
				a,
				z1
			]
		]);
	}
	level(material, [u0, u1], [v0, v1], z, isUnderside = false) {
		const corners = [
			[
				u0,
				v0,
				z
			],
			[
				u1,
				v0,
				z
			],
			[
				u1,
				v1,
				z
			],
			[
				u0,
				v1,
				z
			]
		];
		this.face(material, isUnderside ? [...corners].reverse() : corners);
	}
	/**
	* A level or sloping face from the castle's wall out to v1. Where the gate is in an octagon's face, it goes round that
	* to the walls behind: the octagon is as wide as its face, 1, there, and widens by as much as it goes back.
	*/
	toWall(material, half, back, v1, z) {
		const up = typeof z === "number" ? () => z : z;
		for (const side of [-1, 1]) {
			const add = (corners) => this.face(material, (side > 0 ? corners : [...corners].reverse()).map(([u, v]) => [
				side * u,
				v,
				up(u)
			]));
			add([
				[0, 0],
				[half, 0],
				[half, v1],
				[0, v1]
			]);
			if (back < 0) add([
				[.5, 0],
				[.5 - back, back],
				[half, back],
				[half, 0]
			]);
		}
	}
	/** A square block, its upright sides divided where the light on them changes fast. */
	block(material, u, v, [z0, z1], { under = false, back = true, top = true, bands = [] } = {}) {
		const heights = [
			z0,
			...bands.filter((z) => z > z0 + .01 && z < z1 - .01),
			z1
		];
		heights.slice(1).forEach((high, i) => {
			const z = [heights[i], high];
			this.front(material, u, v[1], z);
			if (back) this.front(material, u, v[0], z, true);
			this.side(material, u[1], v, z);
			this.side(material, u[0], v, z, true);
		});
		if (top) this.level(material, u, v, z1);
		if (under) this.level(material, u, v, z0, true);
	}
	/** The face of a wall round an arch, all in one plane. */
	round(material, line, half, v, [z0, z1], isBack = false, bands = []) {
		const [left, right] = [line[0][0], line.at(-1)[0]];
		const heights = [
			z0,
			...bands,
			z1
		];
		heights.slice(1).forEach((high, i) => {
			this.front(material, [-half, left], v, [heights[i], high], isBack);
			this.front(material, [right, half], v, [heights[i], high], isBack);
		});
		const over = line.slice(1, -1);
		over.slice(1).forEach(([u, z], i) => {
			const [t, y] = over[i];
			const corners = [
				[
					u,
					v,
					z
				],
				[
					t,
					v,
					y
				],
				[
					t,
					v,
					z1
				],
				[
					u,
					v,
					z1
				]
			];
			this.face(material, isBack ? [...corners].reverse() : corners);
		});
	}
	/** The face between two arches, one round the other, in one plane. */
	between(material, inner, outer, v, isBack = false) {
		inner.slice(1).forEach(([u, z], i) => {
			const [[t, y], [ou, oz], [ot, oy]] = [
				inner[i],
				outer[i + 1],
				outer[i]
			];
			const corners = [
				[
					u,
					v,
					z
				],
				[
					t,
					v,
					y
				],
				[
					ot,
					v,
					oy
				],
				[
					ou,
					v,
					oz
				]
			];
			this.face(material, isBack ? [...corners].reverse() : corners);
		});
	}
	/** The inside of an arch, seen from under it. */
	soffit(material, line, [v0, v1]) {
		line.slice(1).forEach(([u, z], i) => {
			const [t, y] = line[i];
			this.face(material, [
				[
					t,
					v0,
					y
				],
				[
					t,
					v1,
					y
				],
				[
					u,
					v1,
					z
				],
				[
					u,
					v0,
					z
				]
			]);
		});
	}
	/** A moulding that stands out round an arch. */
	moulding(line, foot, width, [v0, v1]) {
		const [inner, outer] = [lineOf(line, foot), lineOf(wider(line, width), foot)];
		this.between("Carved stone", inner, outer, v1);
		this.soffit("Carved stone", inner, [v0, v1]);
		outer.slice(1).forEach(([u, z], i) => {
			const [t, y] = outer[i];
			this.face("Carved stone", [
				[
					t,
					v1,
					y
				],
				[
					t,
					v0,
					y
				],
				[
					u,
					v0,
					z
				],
				[
					u,
					v1,
					z
				]
			]);
		});
	}
	/** A slender column or a round tower, from a profile of radius and height. */
	turned(material, u, v, profile, count, [from, to] = [0, 2 * Math.PI], unrolledAt) {
		const [ax, ay] = this.frame.along;
		const start = Exact.atan2(ay, ax);
		const [x, y] = this.at(u, v, 0);
		this.maker.round(material, [x, y], profile, from + start, to + start, count, { unrolledAt });
	}
	/** A square spirelet with a small ball of gilding on it. */
	spirelet(u, v, z, half, high) {
		const ring = (r, up) => [
			[1, 1],
			[-1, 1],
			[-1, -1],
			[1, -1]
		].map(([a, b]) => [
			u + a * r,
			v + b * r,
			z + up
		]);
		const rings = [
			ring(half, 0),
			ring(half, high * .3),
			ring(half * 1.3, high * .34),
			ring(half * .8, high * .42),
			ring(.012, high)
		];
		rings.slice(1).forEach((upper, j) => rings[j].forEach((p, i) => {
			this.face("Carved stone", [
				p,
				rings[j][(i + 1) % 4],
				upper[(i + 1) % 4],
				upper[i]
			]);
		}));
		finial(this.maker, this.at(u, v, z + high - .03), .035);
	}
};
/**
* A wall with a deep arch through it, stepped in towards the back in a number of orders, each with a slender shaft. Its
* front is at v = 0 in the mason's frame.
*/
function archedWall(mason, arch, { half, foot, top, thick, orders, behind }) {
	const STEP = {
		wide: .085,
		deep: .12
	};
	const lines = Array.from({ length: orders }, (_, k) => lineOf(wider(arch, k * STEP.wide), foot));
	lines.forEach((line, k) => {
		const [near, far] = [k === orders - 1 ? 0 : -(orders - 1 - k) * STEP.deep, k === 0 ? -thick : -(orders - k) * STEP.deep];
		mason.soffit("Carved stone", line, [far, near]);
		if (k === orders - 1) return;
		mason.between("Carved stone", line, lines[k + 1], near);
		for (const side of [-1, 1]) {
			const r = .032;
			mason.turned("Carved stone", side * (arch.half + (k + .62) * STEP.wide), near + r * 1.1, [
				[.052000000000000005, Math.max(foot, 0)],
				[.052000000000000005, .12],
				[r, .17],
				[r, arch.springing - .14],
				[.062, arch.springing - .03],
				[.062, arch.springing + .03],
				[0, arch.springing + .03]
			], 8);
		}
	});
	mason.round("Ashlar wall", lines.at(-1), half, 0, [foot, top], false, [.35, .9]);
	mason.round("Ashlar wall", lines[0], behind.half, -thick, [foot, behind.top], true);
}
/** Small stones that carry what stands out over them, in pairs of steps, along a straight wall. */
function corbels(mason, [u0, u1], z, out) {
	const count = Math.max(2, Math.round((u1 - u0) / .32));
	for (let i = 0; i <= count; i++) {
		const u = u0 + (u1 - u0) * i / count;
		mason.block("Carved stone", [u - .055, u + .055], [0, out * .55], [z - .36, z - .16], {
			under: true,
			back: false,
			top: false
		});
		mason.block("Carved stone", [u - .055, u + .055], [0, out], [z - .17, z], {
			under: true,
			back: false,
			top: false
		});
		if (i < count) mason.level(DARK, [u + .09, u + (u1 - u0) / count - .09], [.05, out - .1], z - .004, true);
	}
}
var PARAPET = {
	sill: .34,
	top: .74,
	thick: .13
};
/** How far a machicolation stands out from the wall under it. */
var OVERHANG = .27;
/** Dark slits for archers, in a pale frame, where a wall faces. */
function arrowSlit(mason, z) {
	const frame = (u, up) => mason.block("Carved stone", u, [-.05, .012], up, {
		under: true,
		back: false
	});
	frame([-.1, .1], [z - .46, z + .46]);
	frame([-.19, -.1], [z - .07, z + .13]);
	frame([.1, .19], [z - .07, z + .13]);
	mason.front(DARK, [-.035, .035], .017, [z - .4, z + .4]);
	mason.front(DARK, [-.14, .14], .0175, [z, z + .065]);
}
/** A round tower with a battlement on small stones. It stands in the ground `below`, where that is lower than usual. */
function tower(mason, u, v, { radius, foot, top, hasRoof, string, slits }, below = FOOTING) {
	const COUNT = radius > .9 ? 28 : 20;
	const wall = (profile) => mason.turned("Ashlar wall", u, v, profile, COUNT, void 0, radius);
	const ring = (z) => mason.turned("Carved stone", u, v, [
		[radius, z - .02],
		[radius + .055, z + .03],
		[radius + .055, z + .1],
		[radius, z + .15]
	], COUNT);
	wall([
		[foot + .05, -below],
		[foot + .05, .12],
		[foot, .17],
		[(foot * 2 + radius) / 3, .45],
		[radius, 1.05]
	]);
	wall([
		[radius, 1.05],
		[radius, string],
		[radius, top - .5],
		[radius, top]
	]);
	ring(1.05);
	if (string > 1.5) ring(string);
	const wide = radius + OVERHANG;
	const stones = Math.round(2 * Math.PI * radius / .36);
	for (let i = 0; i < stones; i++) corbelAt(mason.looking(u, v, i * 2 * Math.PI / stones), radius, top, Math.PI * radius / stones);
	mason.turned("Carved stone", u, v, [
		[radius - .02, top],
		[wide + .03, top],
		[wide + .03, top + .06],
		[wide, top + .09]
	], COUNT);
	const inside = wide - PARAPET.thick;
	wall([
		[wide, top + .09],
		[wide, top + PARAPET.sill],
		[inside, top + PARAPET.sill],
		[inside, top]
	]);
	const merlons = Math.round(2 * Math.PI * wide / .72);
	for (let i = 0; i < merlons; i++) {
		const [from, to] = [(i + .2) * 2 * Math.PI / merlons, (i + .8) * 2 * Math.PI / merlons];
		const [low, high] = [top + PARAPET.sill, top + PARAPET.top];
		const [outer, inner] = [wide - .012, inside + .012];
		mason.turned("Ashlar wall", u, v, [
			[outer, low],
			[outer, high],
			[inner, high],
			[inner, low]
		], 3, [from, to], radius);
		for (const [angle, isStart] of [[from, true], [to, false]]) {
			const at = (r, z) => [
				u + r * Exact.cos(angle),
				v + r * Exact.sin(angle),
				z
			];
			const corners = [
				at(inner, low),
				at(outer, low),
				at(outer, high),
				at(inner, high)
			];
			mason.face("Ashlar wall", isStart ? corners : corners.reverse());
		}
	}
	if (hasRoof) {
		const [eaves, height] = [inside - .04, radius * 2.7];
		mason.turned("Roof slates", u, v, [
			[eaves, top + .12],
			[eaves * .8, top + .45],
			[eaves * .42, top + height * .55],
			[.03, top + height]
		], 20);
		finial(mason.maker, mason.at(u, v, top + height - .04), .09);
	} else mason.turned("Flagstone floor", u, v, [[inside, top + .02], [0, top + .02]], COUNT);
	for (const [degrees, z] of slits) {
		const facing = degrees * Math.PI / 180;
		arrowSlit(mason.looking(u + radius * Exact.cos(facing), v + radius * Exact.sin(facing), facing), z);
	}
}
function drum(mason, { drums: { aside, out, radius, foot, top, hasRoofs }, body }, side, below) {
	const slits = [
		[62, 2.05],
		[8, 2.05],
		[100, top - 1.15],
		[35, top - 1.15]
	].filter(([, z]) => z < top - .9).map(([angle, z]) => [side > 0 ? angle : 180 - angle, z]);
	tower(mason, aside * side, out, {
		radius,
		foot,
		top,
		hasRoof: hasRoofs,
		string: body.top - 1.35,
		slits
	}, below);
}
/** One of the stones round the top of a tower, and the hole beside it. */
function corbelAt(mason, radius, z, half) {
	const stone = (deep, low, high) => mason.block("Carved stone", [-.055, .055], [radius - .02, radius + deep], [low, high], {
		under: true,
		back: false,
		top: false
	});
	stone(OVERHANG * .55, z - .38, z - .17);
	stone(OVERHANG, z - .18, z);
	mason.level(DARK, [.085, 2 * half - .085], [radius + .03, radius + OVERHANG - .08], z - .004, true);
}
function gatehouse(mason, whole, back, bridge) {
	const { passage, arch, body } = whole;
	const { length, halfWidth: half } = passage;
	const vault = {
		half,
		springing: passage.springing,
		top: passage.top
	};
	const front = mason.looking(0, length, Math.PI / 2);
	/** The front reaches in behind both towers. */
	const across = FRONT_ACROSS;
	const thick = .5;
	archedWall(front, arch, {
		half: across,
		foot: -.6,
		top: body.top,
		thick,
		orders: 3,
		behind: {
			half: half + .02,
			top: passage.top + .02
		}
	});
	for (const side of [-1, 1]) {
		const isLeft = side < 0;
		for (const z of [
			[-.6, .35],
			[.35, 1],
			[1, body.top - .5],
			[body.top - .5, body.top]
		]) mason.side("Ashlar wall", side * body.halfWidth, [back, whole.drums.out], z, isLeft);
		for (const z of [[-.05, .35], [.35, passage.springing]]) mason.side("Ashlar wall", side * half, [BACK_FACE, length - thick], z, !isLeft);
		mason.block("Carved stone", side < 0 ? [-half, -half + .045] : [half - .045, half], [BACK_FACE, length - thick], [passage.springing - .07, passage.springing], { under: true });
	}
	mason.toWall("Flagstone floor", body.halfWidth, back, whole.drums.out, body.top);
	mason.level("Flagstone floor", [-1.7, across], [whole.drums.out, length], body.top);
	mason.level("Flagstone floor", [-half - .05, half + .05], [0, length + .02], PAVING);
	const curve = lineOf(vault, passage.springing, 8).slice(1, -1);
	mason.soffit("Ashlar wall", curve, [BACK_FACE, length - thick]);
	const inner = lineOf({
		half: half - .07,
		springing: vault.springing,
		top: vault.top - .09
	}, passage.springing, 8).slice(1, -1);
	const ribs = Math.max(2, Math.round((length - thick) / .8));
	for (let i = 0; i < ribs; i++) {
		const v = BACK_FACE + .05 + (length - thick - BACK_FACE - .1) * i / (ribs - 1);
		const span = [v - .06, v + .06];
		mason.soffit("Carved stone", inner, span);
		mason.between("Carved stone", inner, curve, span[1]);
		mason.between("Carved stone", inner, curve, span[0], true);
	}
	const way = lineOf(GATE_WAY, -.05);
	mason.round("Ashlar wall", way, half + .02, BACK_FACE, [-.05, passage.top + .02]);
	mason.soffit("Carved stone", way, [0, BACK_FACE]);
	const courseAt = arch.top + OVER_ARCH;
	front.block("Carved stone", [-1.7, across], [0, .05], [courseAt, courseAt + LEDGE$1], {
		under: true,
		back: false
	});
	if (body.top - .4 - courseAt > 1.1) for (const u of [-.42, .42]) arrowSlit(front.looking(u, 0, Math.PI / 2), (courseAt + LEDGE$1 + body.top - .36) / 2);
	corbels(front, [-1.2, 1.2], body.top, OVERHANG);
	front.level("Carved stone", [-1.7, across], [0, OVERHANG], body.top, true);
	front.block("Ashlar wall", [-1.7, across], [OVERHANG - PARAPET.thick, OVERHANG], [body.top, body.top + PARAPET.sill]);
	const width = 2 * across;
	const stops = [
		0,
		...crenels(width).flat(),
		width
	];
	for (let i = 0; i < stops.length; i += 2) front.block("Ashlar wall", [stops[i] - across, stops[i + 1] - across], [OVERHANG - PARAPET.thick, OVERHANG], [body.top + PARAPET.sill, body.top + PARAPET.top]);
	for (const side of [-1, 1]) {
		const [near, far] = [mason.at(side * body.halfWidth, back + .2, 0), mason.at(side * body.halfWidth, whole.drums.out - .6, 0)];
		const [from, to] = side > 0 ? [near, far] : [far, near];
		lowWall(mason.maker, frameOf$1([from[0], from[1]], [to[0], to[1]], body.top), "battlements");
		drum(mason, whole, side, bridge ? 1.4 : FOOTING);
	}
}
/** A low rail on small turned columns, between two places along v. */
function balustrade(mason, u, [v0, v1], z) {
	const HALF = .075;
	mason.block("Carved stone", [u - HALF, u + HALF], [v0, v1], [z, z + .06]);
	mason.block("Carved stone", [u - HALF - .015, u + HALF + .015], [v0, v1], [z + .38, z + .46], { under: true });
	const count = Math.max(2, Math.round((v1 - v0) / .21));
	for (let i = 0; i < count; i++) mason.turned("Carved stone", u, v0 + (i + .5) * (v1 - v0) / count, [
		[.05, z + .06],
		[.055, z + .17],
		[.026, z + .27],
		[.05, z + .38]
	], 6);
}
/** A square post with a cap and a ball on it. */
function post(mason, u, v, half, [z0, z1]) {
	mason.block("Carved stone", [u - half, u + half], [v - half, v + half], [z0, z1], { bands: [z1 - .8] });
	mason.block("Carved stone", [u - half - .04, u + half + .04], [v - half - .04, v + half + .04], [z1, z1 + .08], { under: true });
	const r = half * .8;
	const ball = Array.from({ length: 7 }, (_, i) => {
		const angle = -Math.PI / 2 + .5 + (Math.PI - .5) * i / 6;
		return [Math.max(0, r * Exact.cos(angle)), z1 + .08 + r * .88 + r * Exact.sin(angle)];
	});
	mason.turned("Carved stone", u, v, ball, 12);
}
function porch(mason, whole, back) {
	const { halfWidth: half, depth, arch, vault, eaves, apex, landing, steps } = whole;
	const thick = .35;
	const front = mason.looking(0, depth, Math.PI / 2);
	archedWall(front, arch, {
		half,
		foot: 0,
		top: eaves,
		thick,
		orders: 4,
		behind: {
			half: vault.half,
			top: vault.top + .02
		}
	});
	front.moulding(wider(arch, .255 + .03), arch.springing, .09, [0, .05]);
	const middle = (BACK_FACE + depth - thick) / 2;
	const reach = (depth - thick - BACK_FACE) / 2;
	const low = {
		half: .56,
		springing: .86,
		top: 1.52
	};
	for (const side of [-1, 1]) {
		archedWall(mason.looking(side * half, middle, side > 0 ? 0 : Math.PI), low, {
			half: reach + .02,
			foot: 0,
			top: eaves,
			thick: half - vault.half,
			orders: 2,
			behind: {
				half: reach + .02,
				top: vault.springing
			}
		});
		mason.side("Ashlar wall", side * half, [back, middle - reach], [-.05, eaves], side < 0);
		mason.side("Ashlar wall", side * half, [middle + reach, depth], [0, eaves], side < 0);
	}
	const curve = lineOf(vault, vault.springing, 10).slice(1, -1);
	mason.soffit("Ashlar wall", curve, [BACK_FACE, depth - thick]);
	const inner = lineOf({
		half: vault.half - .08,
		springing: vault.springing,
		top: vault.top - .1
	}, vault.springing, 10).slice(1, -1);
	for (const v of [
		BACK_FACE + .08,
		middle,
		depth - thick - .08
	]) {
		mason.soffit("Carved stone", inner, [v - .07, v + .07]);
		mason.between("Carved stone", inner, curve, v + .07);
		mason.between("Carved stone", inner, curve, v - .07, true);
	}
	for (const side of [-1, 1]) mason.block("Carved stone", side < 0 ? [-vault.half, -vault.half + .06] : [vault.half - .06, vault.half], [BACK_FACE, depth - thick], [vault.springing - .09, vault.springing], { under: true });
	const way = lineOf(GATE_WAY, -.05);
	mason.round("Ashlar wall", way, vault.half + .02, BACK_FACE, [-.05, vault.top + .02]);
	mason.soffit("Carved stone", way, [0, BACK_FACE]);
	mason.moulding(wider(GATE_WAY, .05), 0, .09, [BACK_FACE, BACK_FACE + .05]);
	rosette(mason.looking(0, BACK_FACE, Math.PI / 2), 2.4, .42);
	front.face("Ashlar wall", [
		[
			half + .08,
			0,
			eaves
		],
		[
			-half - .08,
			0,
			eaves
		],
		[
			0,
			0,
			apex + .1
		]
	]);
	rosette(front, (eaves * 2 + apex) / 3 + .02, .42);
	front.block("Carved stone", [-half, half], [0, .05], [eaves - LEDGE$1, eaves], {
		under: true,
		back: false
	});
	const [run, rise] = [half + .1, apex - eaves + .1];
	for (const side of [-1, 1]) {
		const edge = (k, up, v) => [
			side * run * (1 - k),
			v,
			eaves - .06 + rise * k + up
		];
		const faces = (corners) => front.face("Carved stone", side > 0 ? corners : [...corners].reverse());
		faces([
			edge(0, 0, .1),
			edge(0, .16, .1),
			edge(1, .16, .1),
			edge(1, 0, .1)
		].reverse());
		faces([
			edge(0, .16, .1),
			edge(0, .16, -.12),
			edge(1, .16, -.12),
			edge(1, .16, .1)
		].reverse());
		faces([
			edge(0, 0, .1),
			edge(0, 0, 0),
			edge(1, 0, 0),
			edge(1, 0, .1)
		]);
		faces([
			edge(0, 0, .1),
			edge(0, .16, .1),
			edge(0, .16, -.12),
			edge(0, 0, -.12)
		]);
		faces([
			edge(0, .16, -.12),
			edge(0, 0, -.12),
			edge(1, 0, -.12),
			edge(1, .16, -.12)
		].reverse());
		mason.level("Carved stone", side > 0 ? [half - .02, half + .1] : [-half - .1, -half + .02], [back, depth], eaves - .07, true);
	}
	mason.toWall("Roof slates", half + .1, back, depth - .1, (u) => apex + .02 - u / (half + .1) * (apex + .08 - eaves));
	mason.face("Ashlar wall", [
		[
			-half - .1,
			0,
			eaves - .06
		],
		[
			half + .1,
			0,
			eaves - .06
		],
		[
			0,
			0,
			apex + .02
		]
	]);
	finial(mason.maker, mason.at(0, depth, apex + .16), .08);
	for (const side of [-1, 1]) {
		const u = side * (half + PORCH_BUTTRESS.aside);
		const at = depth + PORCH_BUTTRESS.out - .22;
		mason.block("Ashlar wall", [u - .24, u + .24], [at - .24, at + .3], [-.05, 1.3], { bands: [.35] });
		mason.block("Carved stone", [u - .27, u + .27], [at - .27, at + .33], [-.05, .16]);
		mason.block("Ashlar wall", [u - .2, u + .2], [at - .2, at + .22], [1.3, eaves + .15]);
		mason.block("Carved stone", [u - .24, u + .24], [at - .24, at + .26], [eaves + .15, eaves + .25], { under: true });
		mason.spirelet(u, at, eaves + .25, .15, 1.5);
	}
	const climb = steps.count * steps.riser;
	const [wide, edge] = [steps.halfWidth, steps.halfWidth + CHEEK];
	mason.toWall("Flagstone floor", edge, back, landing, PAVING);
	for (const side of [-1, 1]) {
		const slab = -.02;
		for (const z of [[-climb - FOOTING, -climb + .35], [-climb + .35, slab]]) mason.side("Ashlar wall", side * edge, [back, landing], z, side < 0);
		mason.side("Carved stone", side * edge, [back, landing], [slab, PAVING], side < 0);
		balustrade(mason, side * (edge - CHEEK / 2), [back + .5, landing - .12], PAVING);
	}
	for (let i = 0; i < steps.count; i++) {
		const [v, high] = [landing + i * steps.tread, PAVING - i * steps.riser];
		mason.front("Flagstone floor", [-wide, wide], v, [high - steps.riser, high - steps.riser + .028]);
		mason.front("Carved stone", [-wide, wide], v, [high - steps.riser + .028, high]);
		const nose = i === steps.count - 1 ? 0 : .07;
		mason.level("Flagstone floor", [-wide, wide], [v, v + steps.tread - nose], high - steps.riser);
		if (nose > 0) mason.level("Carved stone", [-wide, wide], [v + steps.tread - nose, v + steps.tread], high - steps.riser);
	}
	const foot = landing + steps.count * steps.tread;
	for (const side of [-1, 1]) {
		const [u0, u1] = side < 0 ? [-edge, -wide] : [wide, edge];
		const top = (v) => .38 - (v - landing) / (foot - landing) * climb;
		const [near, far] = [landing, foot];
		const base = -climb - FOOTING;
		mason.face("Ashlar wall", [
			[
				u1,
				near,
				base
			],
			[
				u1,
				far,
				base
			],
			[
				u1,
				far,
				top(far)
			],
			[
				u1,
				near,
				top(near)
			]
		]);
		mason.face("Ashlar wall", [
			[
				u0,
				far,
				base
			],
			[
				u0,
				near,
				base
			],
			[
				u0,
				near,
				top(near)
			],
			[
				u0,
				far,
				top(far)
			]
		]);
		mason.face("Carved stone", [
			[
				u0,
				near,
				top(near)
			],
			[
				u1,
				near,
				top(near)
			],
			[
				u1,
				far,
				top(far)
			],
			[
				u0,
				far,
				top(far)
			]
		]);
		mason.front("Ashlar wall", [u0, u1], far, [base, top(far)]);
		mason.front("Ashlar wall", [u0, u1], near, [PAVING, top(near)], true);
		post(mason, (u0 + u1) / 2, landing, CHEEK / 2 + .03, [-.4, .62]);
		post(mason, (u0 + u1) / 2, foot, CHEEK / 2 + .03, [base, .62 - climb]);
	}
	mason.level("Flagstone floor", [-PATH.halfWidth, PATH.halfWidth], [foot, foot + PATH.long], PAVING - climb - .004);
}
/** A carved round: a ring, and eight petals within it. */
function rosette(mason, z, radius) {
	const COUNT = 24;
	const spot = (angle, r, v) => [
		r * Exact.cos(angle),
		v,
		z + r * Exact.sin(angle)
	];
	const rings = [
		[radius, 0],
		[radius, .05],
		[radius * .84, .05],
		[radius * .8, .012]
	];
	for (let i = 0; i < COUNT; i++) {
		const [a, b] = [i * 2 * Math.PI / COUNT, (i + 1) * 2 * Math.PI / COUNT];
		rings.slice(1).forEach(([r, v], j) => {
			const [s, w] = rings[j];
			mason.face("Carved stone", [
				spot(b, s, w),
				spot(a, s, w),
				spot(a, r, v),
				spot(b, r, v)
			]);
		});
		mason.face(DARK, [
			spot(b, radius * .8, .012),
			spot(a, radius * .8, .012),
			spot(0, 0, .012)
		]);
	}
	for (let i = 0; i < 8; i++) {
		const angle = i * Math.PI / 4;
		const petal = [
			[.1, 0],
			[.48, -.26],
			[.76, 0],
			[.48, .26]
		].map(([r, turn]) => spot(angle - turn, r * radius, .022));
		mason.face("Carved stone", petal);
	}
}
/** A chain of flat iron links between two places, each turned a quarter from the last. */
function chain(mason, from, to) {
	const LINK = {
		long: .17,
		half: .032,
		thick: .009
	};
	const along = to.map((value, i) => value - from[i]);
	const size = Math.hypot(...along);
	const d = along.map((value) => value / size);
	const flat = Math.hypot(d[0], d[1]);
	const a = [
		-d[1] / flat,
		d[0] / flat,
		0
	];
	const b = [
		-d[2] * a[1],
		d[2] * a[0],
		d[0] * a[1] - d[1] * a[0]
	];
	const count = Math.round(size / (LINK.long * .82));
	for (let i = 0; i < count; i++) {
		const [wide, thin] = i % 2 === 0 ? [a, b] : [b, a];
		const middle = from.map((value, k) => value + along[k] * ((i + .5) / count));
		const at = (l, w, t) => [
			0,
			1,
			2
		].map((k) => middle[k] + d[k] * l * LINK.long * .5 + wide[k] * w * LINK.half + thin[k] * t * LINK.thick);
		const ring = [
			[1, 1],
			[-1, 1],
			[-1, -1],
			[1, -1]
		];
		const faces = [
			...ring.map(([w, t], k) => {
				const [x, y] = ring[(k + 1) % 4];
				return [
					at(-1, w, t),
					at(-1, x, y),
					at(1, x, y),
					at(1, w, t)
				];
			}),
			ring.map(([w, t]) => at(1, w, t)),
			ring.map(([w, t]) => at(-1, w, t)).reverse()
		];
		for (const face of faces) mason.face(DARK, i % 2 === 0 ? face : [...face].reverse());
	}
}
/** The deck of the bridge is this high over the castle's ground, and its planks this thick. */
var DECK = .1;
/** Between one plank of the drawbridge and the next. */
var PLANK_GAP = .012;
/** `isWound`: its drawbridge moves, and is drawn by the machine that winds it (`drawbridge` in src/props/drawbridge.ts). */
function moatBridge(mason, { halfWidth: half, from, lands, to }, arch, isWound) {
	const planks = Math.round((lands - from) / .19);
	if (!isWound) for (let i = 0; i < planks; i++) {
		const [v0, v1] = [from + (lands - from) * i / planks, from + (lands - from) * (i + 1) / planks - PLANK_GAP];
		mason.block("Rough timber", [-half, half], [v0, v1], [.05, DECK], { under: true });
	}
	if (!isWound) for (const u of [
		-half + .12,
		0,
		half - .12
	]) mason.block("Rough timber", [u - .06, u + .06], [from, lands - .03], [-.07, .05], {
		under: true,
		top: false
	});
	if (!isWound) for (const v of [from + .35, lands - .12]) mason.block(DARK, [-half - .01, half + .01], [v - .035, v + .035], [.045000000000000005, .10800000000000001]);
	for (const side of [-1, 1]) {
		const [u, z] = [side * (arch.half + .12), arch.top + .13];
		const face = mason.looking(u, from, Math.PI / 2);
		face.block("Carved stone", [-.11, .11], [-.04, .045], [z - .11, z + .13], {
			under: true,
			back: false
		});
		face.front(DARK, [-.06, .06], .05, [z - .06, z + .08]);
		if (!isWound) chain(mason, [
			u,
			from + .05,
			z
		], [
			side * (half - .05),
			lands - .12,
			.12000000000000001
		]);
	}
	const edge = half + .24;
	const [pier, bank] = [lands + .5, to - .75];
	const middle = (pier + bank) / 2;
	const span = {
		half: (bank - pier) / 2,
		springing: -.75,
		top: -.2
	};
	mason.level("Flagstone floor", [-half, half], [lands - PLANK_GAP, to], DECK);
	mason.front("Carved stone", [-edge, edge], lands - .02, [-2.8, DECK], true);
	mason.front("Carved stone", [-edge, edge], to, [-.6, DECK]);
	const line = lineOf(span, -2.8, 5);
	for (const side of [-1, 1]) {
		mason.looking(side * edge, middle, side > 0 ? 0 : Math.PI).round("Ashlar wall", line, span.half, 0, [-2.8, .12000000000000001]);
		const [near, far] = [[lands - .02, pier], [bank, to]];
		for (const v of [near, far]) mason.side("Ashlar wall", side * edge, v, [-2.8, .12000000000000001], side < 0);
		const u = side > 0 ? [half, edge] : [-edge, -half];
		mason.block("Ashlar wall", u, [lands + .15, to - .15], [DECK, .52], {
			back: false,
			top: false
		});
		mason.block("Carved stone", [u[0] - .03, u[1] + .03], [lands + .15, to - .15], [.52, .6], { under: true });
		for (const v of [lands + .16, to - .16]) post(mason, (u[0] + u[1]) / 2, v, .16, [-2.8, .76]);
	}
	mason.looking(0, middle, 0).soffit("Carved stone", line, [-edge, edge]);
}
/** A straight wall with a battlement on its outer side, between two places in the frame. Outside is on the right of the way from one to the other. */
function curtain(mason, [u0, v0], [u1, v1], thick, top, slits) {
	const length = Math.hypot(u1 - u0, v1 - v0);
	const wall = mason.looking((u0 + u1) / 2, (v0 + v1) / 2, Exact.atan2(-(u1 - u0), v1 - v0));
	const half = length / 2;
	wall.block("Ashlar wall", [-half, half], [-thick, 0], [-1.2, top], { bands: [.35, .9] });
	wall.block("Carved stone", [-half, half], [0, .05], [top - .12, top], {
		under: true,
		back: false
	});
	const deep = [-.14, .05];
	wall.block("Ashlar wall", [-half, half], deep, [top, top + PARAPET.sill], { top: true });
	const stops = [
		0,
		...crenels(length).flat(),
		length
	];
	for (let i = 0; i < stops.length; i += 2) wall.block("Ashlar wall", [stops[i] - half, stops[i + 1] - half], deep, [top + PARAPET.sill, top + PARAPET.top]);
	for (const share of slits) arrowSlit(wall.looking((share - .5) * length, 0, Math.PI / 2), .95);
}
/** The gate in a barbican's side: the same arch as the gatehouse's, through a block of its own. */
var BARBICAN_GATE = {
	half: 1.15,
	before: .55,
	behind: .65,
	top: 3.25
};
function barbican(mason, { side, halfWidth: half, from, to, wallTop, gateOut, turrets }, arch) {
	const thick = .36;
	const slits = (degrees) => degrees.map((angle) => [angle, turrets.top - 1.1]);
	const turret = (u, v, facing) => tower(mason, u, v, {
		...turrets,
		hasRoof: false,
		string: 0,
		slits: slits(facing)
	}, 2);
	curtain(mason, [half, to], [-half, to], thick, wallTop, [.3, .7]);
	const gate = BARBICAN_GATE;
	const sideWall = (u, v0, v1, marks) => u > 0 ? curtain(mason, [u, v0], [u, v1], thick, wallTop, marks) : curtain(mason, [u, v1], [u, v0], thick, wallTop, marks);
	sideWall(-side * half, from, to, [.35, .65]);
	sideWall(side * half, from, gateOut - gate.half + .05, []);
	sideWall(side * half, gateOut + gate.half - .05, to, []);
	turret(half, to, [20, 65]);
	turret(-half, to, [160, 115]);
	turret(half, from, [0]);
	turret(-half, from, [180]);
	const deep = gate.before + gate.behind;
	const face = mason.looking(side * (half + gate.before), gateOut, side > 0 ? 0 : Math.PI);
	archedWall(face, arch, {
		half: gate.half,
		foot: -.6,
		top: gate.top,
		thick: deep,
		orders: 3,
		behind: {
			half: gate.half,
			top: gate.top
		}
	});
	for (const end of [-1, 1]) for (const z of [
		[-.6, .35],
		[.35, 1],
		[1, gate.top]
	]) face.side("Ashlar wall", end * gate.half, [-deep, 0], z, end < 0);
	face.level("Flagstone floor", [-gate.half, gate.half], [-deep, 0], gate.top);
	corbels(face, [-gate.half + .06, gate.half - .06], gate.top, OVERHANG);
	face.level("Carved stone", [-gate.half, gate.half], [0, OVERHANG], gate.top, true);
	const parapet = (v) => {
		face.block("Ashlar wall", [-gate.half, gate.half], v, [gate.top, gate.top + PARAPET.sill]);
		const stops = [
			0,
			...crenels(2 * gate.half).flat(),
			2 * gate.half
		];
		for (let i = 0; i < stops.length; i += 2) face.block("Ashlar wall", [stops[i] - gate.half, stops[i + 1] - gate.half], v, [gate.top + PARAPET.sill, gate.top + PARAPET.top]);
	};
	parapet([OVERHANG - PARAPET.thick, OVERHANG]);
	parapet([-deep, -deep + PARAPET.thick]);
	const paved = COURT_PAVING;
	mason.level("Flagstone floor", [-paved, paved], [from + .2, gateOut + paved], PAVING);
	const across = side > 0 ? [paved, half + gate.before + .4] : [-half - gate.before - .4, -paved];
	mason.level("Flagstone floor", across, [gateOut - paved, gateOut + paved], PAVING);
}
/** Draws what stands before a gate. A plain gate has nothing. */
function buildEntrance(maker, entrance, isWound = false) {
	const mason = new Mason(maker, entrance);
	const { gatehouse: house, bridge } = entrance;
	if (house) gatehouse(mason, house, entrance.back, bridge);
	if (house && bridge) moatBridge(mason, bridge, house.arch, isWound);
	if (house && entrance.barbican) barbican(mason, entrance.barbican, house.arch);
	if (entrance.porch) porch(mason, entrance.porch, entrance.back);
}
// ../edsaperia/castle/src/castle/features/entrances.ts
var entrances = feature({
	name: "entrances",
	make({ storeys, outsideAt }) {
		for (const entrance of entrancesOf(storeys.plan)) buildEntrance(outsideAt(entrance.at), entrance, entrance.isFront && isGateWound(storeys));
	}
});
// ../edsaperia/castle/src/castle/features/greatArches.ts
var greatArches = feature({
	name: "great arches",
	vaults({ storeys }) {
		const { plan } = storeys;
		const found = [];
		for (const arch of plan.arches) {
			if (arch.over === "hall") continue;
			const { rows, bays, springing, top, widest } = shapeOfArch(storeys, arch);
			const facets = bays.flatMap(({ a, b, isEnd }) => vaultFacets(rows, a, b, isEnd, springing, top, widest));
			found.push({
				floor: arch.floor - 1,
				cells: arch.cells,
				facets
			});
		}
		return found;
	},
	make(castle) {
		const { storeys } = castle;
		const made = {
			pillars: [],
			ribs: []
		};
		for (const arch of storeys.plan.arches) {
			if (arch.over === "hall") continue;
			const { rows, bays, linesA, linesB, isAlongA, springing } = shapeOfArch(storeys, arch);
			const free = /* @__PURE__ */ new Set();
			const halves = /* @__PURE__ */ new Set();
			/** Where each half pier stands, by its key. */
			const halfAt = /* @__PURE__ */ new Map();
			for (const { at, from } of arch.piers) if (Array.from({ length: 8 }, (_, i) => i * Math.PI / 4).some((turn) => isBuilt(storeys.at(from, storeys.cellAt(at[0] + Exact.cos(turn) * .1, at[1] + Exact.sin(turn) * .1))))) {
				halfPier(castle, at, arch, springing);
				halves.add(pointKey(at));
				halfAt.set(pointKey(at), at);
			} else if (compoundGreatPier(castle, at, (from - 1) * FLOOR$3, springing)) free.add(pointKey(at));
			else greatPier(castle, at, (from - 1) * FLOOR$3, springing, HALF_BAND);
			const own = new Set(arch.cells);
			const facets = castle.undersideAt(arch.floor - 1, arch.cells[0]) ?? [];
			const [ends, across] = isAlongA ? [linesA, linesB] : [linesB, linesA];
			for (const s of [ends[0], ends.at(-1)]) for (const t of across) {
				const [a, b] = isAlongA ? [s, t] : [t, s];
				const at = [rows.a[0] * a + rows.b[0] * b, rows.a[1] * a + rows.b[1] * b];
				halfPier(castle, at, arch, springing);
				halves.add(pointKey(at));
				halfAt.set(pointKey(at), at);
			}
			const coreAt = coresAt([...[...free].map((key) => ({
				at: arch.piers.find(({ at }) => pointKey(at) === key).at,
				core: shaftReach(GREAT_PILLAR)
			})), ...[...halves].map((key) => ({
				at: halfAt.get(key),
				core: PIER / 2
			}))]);
			for (const rib of vaultRibs(rows, bays, facets, springing, (p) => own.has(storeys.cellAt(...p) ?? ""), coreAt)) {
				const [x, y] = rib.line[Math.floor(rib.line.length / 2)];
				drawRib(castle.outsideAt([x, y]), rib);
				made.ribs.push({
					...rib,
					arch: arch.cells[0]
				});
			}
			const head = wideHead(springing);
			for (const key of free) made.pillars.push({
				arch: arch.cells[0],
				at: arch.piers.find(({ at }) => pointKey(at) === key).at,
				reach: abacusReach(GREAT_PILLAR),
				abacus: head.abacus,
				springer: head.springer
			});
			for (const key of halves) made.pillars.push({
				arch: arch.cells[0],
				at: halfAt.get(key),
				reach: PIER + CAPITAL_FLARE,
				abacus: head.abacus,
				springer: head.springer
			});
		}
		return made;
	}
});
/** A pier against a wall, at an arch's end or beside it, down to whatever is the first to carry it. */
function halfPier(castle, at, { cells, floor }, springing) {
	const { storeys } = castle;
	const open = (on) => Array.from({ length: 12 }, (_, i) => (i + .5) / 6 * Math.PI).some((turn) => {
		const beside = storeys.cellAt(at[0] + Exact.cos(turn) * PIER, at[1] + Exact.sin(turn) * PIER);
		return beside !== void 0 && cells.includes(beside) && !isBuilt(storeys.at(on, beside));
	});
	let low = floor - 1;
	while (low > 1 && open(low - 1)) low--;
	greatPier(castle, at, (low - 1) * FLOOR$3, springing, PIER, false);
	for (const id of cells) for (const { from, to } of storeys.cells.get(id).sides) {
		const isStart = pointKey(from) === pointKey(at);
		if (!isStart && pointKey(to) !== pointKey(at)) continue;
		const { at: along, length } = frameOf$1(from, to, 0);
		const [[fx, fy], [tx, ty]] = isStart ? [along(0, 0, 0), along(.35, 0, 0)] : [along(length - .35, 0, 0), along(length, 0, 0)];
		castle.takeWall({
			from: [fx, fy],
			to: [tx, ty],
			low: (low - 1) * FLOOR$3,
			high: springing
		});
	}
}
/** The part of a pier's profile between two heights. */
function between(profile, low, high) {
	const radiusAt = (z) => {
		const i = Math.max(1, profile.findIndex(([, height]) => height >= z));
		const [[r, from], [s, to]] = [profile[i - 1], profile[i]];
		return to - from < 1e-9 ? s : r + (s - r) * (z - from) / (to - from);
	};
	const [first, last] = [profile[0][1], profile.at(-1)[1]];
	const inside = profile.filter(([, z]) => z >= low && z <= high).map(([r, z]) => [r, z]);
	return [
		...low > first ? [[radiusAt(low), low]] : [],
		...inside,
		...high < last ? [[radiusAt(high), high]] : []
	];
}
/**
* A compound pillar for a great pier that stands free in the open all the way up, on ground that needs no deep footing,
* with a shaft under each arch and each crease of the vaults over it. Whether it was one.
*/
function compoundGreatPier(castle, at, foot, top) {
	const { storeys } = castle;
	const depth = foot === 0 ? footAt(storeys, at) : 0;
	if (depth > .6) return false;
	const reach = GREAT_PILLAR.plinth + .02;
	for (let floor = Math.floor(foot / FLOOR$3 + .01) + 1; (floor - 1) * FLOOR$3 < top; floor++) if (Array.from({ length: 12 }, (_, i) => i / 12 * 2 * Math.PI).some((turn) => isBuilt(storeys.at(floor, storeys.cellAt(at[0] + Exact.cos(turn) * reach, at[1] + Exact.sin(turn) * reach))))) return false;
	if (foot === 0) castle.standOnGround(at);
	const whole = {
		at,
		from: 0,
		to: 2 * Math.PI
	};
	const head = wideHead(top);
	compoundPier(castle.outsideAt(at), whole, GREAT_PILLAR, {
		base: foot,
		hasFoot: true,
		head: head.abacus - foot,
		springer: head.springer - foot,
		sink: depth
	}, shaftsIn(whole, WIDE_SHAFTS, head.abacus - foot));
	return true;
}
/** A great pier, but for the parts of it that would stand inside a room beside it. */
function greatPier(castle, at, foot, top, radius, hasBase = true) {
	const { storeys } = castle;
	if (foot === 0) castle.standOnGround(at);
	const depth = foot === 0 ? footAt(storeys, at) : 0;
	const head = wideHead(top);
	const own = [
		...shaft(radius, 0, head.abacus - foot).slice(0, -1),
		[radius + CAPITAL_FLARE - .01, head.abacus - foot],
		[radius + CAPITAL_FLARE - .01, head.springer - foot + .02],
		[0, head.springer - foot + .02]
	];
	const [below, above] = hasBase ? [radius + .05, own] : [radius, [[radius, 0], ...own.slice(3)]];
	const profile = [...foot === 0 ? [[below, -depth]] : [], ...above].map(([r, z]) => [r, z + foot]);
	const WEDGES = 12;
	if (depth > .6) pier(castle.outsideAt(at), "Carved stone", {
		at,
		from: 0,
		to: 2 * Math.PI
	}, 0, between(profile, -depth, 0));
	for (let floor = Math.floor(foot / FLOOR$3 + .01) + 1; (floor - 1) * FLOOR$3 < top; floor++) {
		const part = between(profile, floor > 1 ? (floor - 1) * FLOOR$3 : depth > .6 ? 0 : -FOOTING$1, floor * FLOOR$3);
		for (let i = 0; i < WEDGES; i++) {
			const [from, to] = [i / WEDGES * 2 * Math.PI, (i + 1) / WEDGES * 2 * Math.PI];
			const beside = storeys.cellAt(at[0] + Exact.cos((from + to) / 2) * radius, at[1] + Exact.sin((from + to) / 2) * radius);
			if (!isBuilt(storeys.at(floor, beside))) pier(castle.outsideAt(at), "Carved stone", {
				at,
				from,
				to
			}, 0, part);
		}
	}
}
// ../edsaperia/castle/src/materials/housePlants.ts
/** The campaign's castles by who holds them. Any other castle has the mixture of ivy, wisteria and roses. */
var PLANTS = {
	crumb: "roses",
	dangle: "creeper",
	drool: "brambles",
	honk: "wisteria",
	scratch: "honeysuckle",
	hoot: "old ivy",
	swank: "vine"
};
var plantOf = (house) => PLANTS[house];
var SQUARE = 1.2;
var REACH = 48 * SQUARE / 2;
/** Everything is taken to reach this much further than it does. */
var SPARE = .25;
/** Off the map things are gathered in squares of at least this. */
var FAR_SQUARE = 6;
/** Gathers boxes, in the plan's coordinates, z up. */
var ExtentMaker = class {
	near = /* @__PURE__ */ new Map();
	far = /* @__PURE__ */ new Map();
	add(x0, x1, y0, y1, z0, z1) {
		[x0, x1, y0, y1, z0, z1] = [
			x0 - SPARE,
			x1 + SPARE,
			y0 - SPARE,
			y1 + SPARE,
			z0 - SPARE,
			z1 + SPARE
		];
		if (Math.min(x0, y0) >= -28.799999999999997 && Math.max(x1, y1) < 28.799999999999997) {
			const [i0, i1, j0, j1] = [
				x0,
				x1,
				y0,
				y1
			].map((v) => Math.floor((v + REACH) / SQUARE));
			for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
				const known = this.near.get(j * 48 + i);
				if (!known) this.near.set(j * 48 + i, [z0, z1]);
				else [known[0], known[1]] = [Math.min(known[0], z0), Math.max(known[1], z1)];
			}
			return;
		}
		const [x, y, own] = [
			(x0 + x1) / 2,
			(y0 + y1) / 2,
			Math.hypot(x1 - x0, y1 - y0) / 2
		];
		const size = FAR_SQUARE * 2 ** Math.max(0, Math.ceil(Exact.log2(Math.max(Math.hypot(x, y) / 60, own / FAR_SQUARE))));
		const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
		const [cx, cy] = [(i + .5) * size, (j + .5) * size];
		const radius = Math.hypot(x - cx, y - cy) + own;
		const known = this.far.get(`${size} ${i} ${j}`);
		if (!known) this.far.set(`${size} ${i} ${j}`, [
			cx,
			cy,
			radius,
			z0,
			z1
		]);
		else [known[2], known[3], known[4]] = [
			Math.max(known[2], radius),
			Math.min(known[3], z0),
			Math.max(known[4], z1)
		];
	}
	finish() {
		const { near, far } = this;
		return {
			squares: Int32Array.from(near.keys()),
			heights: Float32Array.from([...near.values()].flat()),
			far: Float32Array.from([...far.values()].flat())
		};
	}
};
/** Of a shape's triangles, by its corners as they are drawn: x, y up, z. `toPlan` is a matrix's 16 numbers, if they are not in the plan's coordinates. */
function extentOf(positions, index, toPlan) {
	const maker = new ExtentMaker();
	const m = toPlan;
	for (let k = 0; k < index.length; k += 3) {
		let x0 = 1e400, x1 = -1e400, y0 = 1e400, y1 = -1e400, z0 = 1e400, z1 = -1e400;
		for (let c = 0; c < 3; c++) {
			const at = index[k + c] * 3;
			const [px, py, pz] = [
				positions[at],
				positions[at + 1],
				positions[at + 2]
			];
			const x = m ? m[0] * px + m[4] * py + m[8] * pz + m[12] : px;
			const z = m ? m[1] * px + m[5] * py + m[9] * pz + m[13] : py;
			const y = -(m ? m[2] * px + m[6] * py + m[10] * pz + m[14] : pz);
			if (x < x0) x0 = x;
			if (x > x1) x1 = x;
			if (y < y0) y0 = y;
			if (y > y1) y1 = y;
			if (z < z0) z0 = z;
			if (z > z1) z1 = z;
		}
		maker.add(x0, x1, y0, y1, z0, z1);
	}
	return maker.finish();
}
// ../edsaperia/castle/src/castle/meshData.ts
/** The same meshes, which now know where they are. */
var placed = (meshes) => meshes.map((mesh) => ({
	...mesh,
	extent: extentOf(mesh.positions, mesh.index)
}));
var DIAGONAL$1 = Math.SQRT1_2;
/** The faces of one material. A castle has some 300,000 corners, so nothing here makes a list for each. */
var Sheet = class {
	/** How many corners there are. */
	corners = 0;
	room = 256;
	positions = /* @__PURE__ */ new Float32Array(768);
	normals = /* @__PURE__ */ new Int8Array(1024);
	uvs = /* @__PURE__ */ new Float32Array(512);
	index = [];
	corner(place, normal, isFlat = Math.abs(normal[2]) > .7) {
		const x = place[0], y = place[1], z = place[2];
		const nx = normal[0], ny = normal[1], nz = normal[2];
		const at = this.corners++;
		if (at === this.room) this.grow();
		this.positions[at * 3] = x;
		this.positions[at * 3 + 1] = z;
		this.positions[at * 3 + 2] = -y;
		this.normals[at * 4] = Math.round(nx * 127);
		this.normals[at * 4 + 1] = Math.round(nz * 127);
		this.normals[at * 4 + 2] = Math.round(-ny * 127);
		if (isFlat) {
			this.uvs[at * 2] = (x + y) * DIAGONAL$1;
			this.uvs[at * 2 + 1] = (y - x) * DIAGONAL$1;
		} else {
			const level = Math.hypot(nx, ny);
			this.uvs[at * 2] = x * (-ny / level) + y * (nx / level);
			this.uvs[at * 2 + 1] = z / Math.max(level, .2);
		}
		return at;
	}
	/** A corner of a shape that is already as it is drawn: y up, and with its own texture coordinates. */
	drawn(x, y, z, nx, ny, nz, u, v) {
		const at = this.corners++;
		if (at === this.room) this.grow();
		this.positions[at * 3] = x;
		this.positions[at * 3 + 1] = y;
		this.positions[at * 3 + 2] = z;
		this.normals[at * 4] = Math.round(nx * 127);
		this.normals[at * 4 + 1] = Math.round(ny * 127);
		this.normals[at * 4 + 2] = Math.round(nz * 127);
		this.uvs[at * 2] = u;
		this.uvs[at * 2 + 1] = v;
		this.index.push(at);
	}
	grow() {
		this.room *= 3;
		const { positions, normals, uvs } = this;
		(this.positions = new Float32Array(3 * this.room)).set(positions);
		(this.normals = new Int8Array(4 * this.room)).set(normals);
		(this.uvs = new Float32Array(2 * this.room)).set(uvs);
	}
};
var minus = (a, b) => [
	a[0] - b[0],
	a[1] - b[1],
	a[2] - b[2]
];
var cross = (a, b) => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
var unit = (a) => {
	const size = Math.hypot(a[0], a[1], a[2]) || 1;
	return [
		a[0] / size,
		a[1] / size,
		a[2] / size
	];
};
/** Collects faces by material. Every face is given anticlockwise as seen from its front. */
var MeshMaker = class {
	sheets = /* @__PURE__ */ new Map();
	sheet(material) {
		let sheet = this.sheets.get(material);
		if (!sheet) this.sheets.set(material, sheet = new Sheet());
		return sheet;
	}
	/** A flat convex face. */
	face(material, corners) {
		let nx = 0, ny = 0, nz = 0;
		for (let i = 0; i < corners.length; i++) {
			const p = corners[i];
			const q = corners[(i + 1) % corners.length];
			nx += (p[1] - q[1]) * (p[2] + q[2]);
			ny += (p[2] - q[2]) * (p[0] + q[0]);
			nz += (p[0] - q[0]) * (p[1] + q[1]);
		}
		if (Math.hypot(nx, ny, nz) < 1e-9) return;
		const sheet = this.sheet(material);
		const n = unit([
			nx,
			ny,
			nz
		]);
		const first = sheet.corners;
		for (let i = 0; i < corners.length; i++) sheet.corner(corners[i], n);
		for (let i = 2; i < corners.length; i++) sheet.index.push(first, first + i - 1, first + i);
	}
	/** A flat face with a picture on it: `pictureAt` gives the texture coordinates of each corner. */
	picture(material, corners, pictureAt) {
		const sheet = this.sheet(material);
		const first = sheet.corners;
		this.face(material, corners);
		if (sheet.corners === first) return;
		corners.forEach((_, i) => {
			[sheet.uvs[(first + i) * 2], sheet.uvs[(first + i) * 2 + 1]] = pictureAt(i);
		});
	}
	/** A level face over an outline that can all be seen from `centre`, facing up, or down if `isUnderside`. */
	level(material, centre, outline, z, isUnderside = false) {
		const sheet = this.sheet(material);
		const n = [
			0,
			0,
			isUnderside ? -1 : 1
		];
		const middle = sheet.corner([...centre, z], n);
		const rim = outline.map((p) => sheet.corner([...p, z], n));
		rim.forEach((a, i) => {
			const b = rim[(i + 1) % rim.length];
			if (isUnderside) sheet.index.push(middle, b, a);
			else sheet.index.push(middle, a, b);
		});
	}
	/**
	* A curved sheet through rows of places, all of one length, shaded smoothly. Its front is on the side from which the
	* rows run upwards when each row runs to the right.
	*/
	sheetThrough(material, rows) {
		const sheet = this.sheet(material);
		const at = rows.map((row, j) => row.map((place, i) => {
			const [left, right] = [row[Math.max(0, i - 1)], row[Math.min(row.length - 1, i + 1)]];
			const [below, above] = [rows[Math.max(0, j - 1)][i], rows[Math.min(rows.length - 1, j + 1)][i]];
			let normal = cross(minus(right, left), minus(above, below));
			if (Math.hypot(...normal) < 1e-9) {
				const other = rows[j > 0 ? j - 1 : j + 1];
				normal = cross(minus(other[Math.min(row.length - 1, i + 1)], other[Math.max(0, i - 1)]), minus(above, below));
			}
			return sheet.corner(place, unit(normal), true);
		}));
		for (let j = 1; j < at.length; j++) for (let i = 1; i < at[j].length; i++) {
			const [a, b, c, d] = [
				at[j - 1][i - 1],
				at[j - 1][i],
				at[j][i],
				at[j][i - 1]
			];
			const same = (p, q) => Math.hypot(...minus(p, q)) < 1e-9;
			if (!same(rows[j - 1][i - 1], rows[j - 1][i])) sheet.index.push(a, b, c);
			if (!same(rows[j][i], rows[j][i - 1])) sheet.index.push(a, c, d);
		}
	}
	/**
	* A shape made with Three.js, in its own coordinates, put in its place by `matrix`. Each of its triangles is laid with the
	* material square on, from a place of its own in the pattern, unless the shape says where (`isLaid`).
	*/
	shape(material, geometry, matrix, isLaid = false) {
		const sheet = this.sheet(material);
		const [position, normal, uv] = [
			"position",
			"normal",
			"uv"
		].map((name) => geometry.getAttribute(name));
		const e = matrix.elements;
		const turned = (x, y, z, row) => e[row] * x + e[4 + row] * y + e[8 + row] * z;
		for (let i = 0; i < position.count; i += 3) {
			const [a, b, c] = [
				i,
				i + 1,
				i + 2
			].map((k) => [
				position.getX(k),
				position.getY(k),
				position.getZ(k)
			]);
			const [fx, fy, fz] = cross(minus(b, a), minus(c, a)).map(Math.abs);
			[
				a,
				b,
				c
			].forEach(([x, y, z], k) => {
				const [nx, ny, nz] = [
					normal.getX(i + k),
					normal.getY(i + k),
					normal.getZ(i + k)
				];
				const [u, v] = isLaid ? [uv.getX(i + k), uv.getY(i + k)] : fy > fx && fy > fz ? [x, -z] : fx > fz ? [z, y] : [x, y];
				sheet.drawn(turned(x, y, z, 0) + e[12], turned(x, y, z, 1) + e[13], turned(x, y, z, 2) + e[14], turned(nx, ny, nz, 0), turned(nx, ny, nz, 1), turned(nx, ny, nz, 2), isLaid ? u : u + e[12], isLaid ? v : v + e[14]);
			});
		}
	}
	/**
	* A round wall about an upright line, shaded smoothly, from one angle anticlockwise to another in `count` flat strips.
	* `profile` gives its [radius, height] from the bottom up, with a crease at each. It is seen from outside, or from
	* within if `isInside`. Its picture runs on round it, as if the wall were unrolled at the radius `unrolledAt`.
	*/
	round(material, [cx, cy], profile, from, to, count, { isInside = false, unrolledAt = Math.max(...profile.map(([r]) => r)) } = {}) {
		const sheet = this.sheet(material);
		const side = isInside ? -1 : 1;
		let up = 0;
		for (let j = 1; j < profile.length; j++) {
			const [[r0, z0], [r1, z1]] = [profile[j - 1], profile[j]];
			const size = Math.hypot(r1 - r0, z1 - z0);
			if (size < 1e-9) continue;
			const [level, rise] = [(z1 - z0) / size * side, -(r1 - r0) / size * side];
			const isFlat = Math.abs(rise) > .7;
			const start = isFlat ? 0 : j === 1 ? z0 : up;
			up = isFlat ? z1 : start + size;
			const rows = [[
				r0,
				z0,
				start
			], [
				r1,
				z1,
				up
			]].map(([r, z, high]) => Array.from({ length: count + 1 }, (_, i) => {
				const angle = from + (to - from) * i / count;
				const [cos, sin] = [Exact.cos(angle), Exact.sin(angle)];
				const at = sheet.corner([
					cx + r * cos,
					cy + r * sin,
					z
				], [
					cos * level,
					sin * level,
					rise
				], isFlat);
				if (!isFlat) [sheet.uvs[at * 2], sheet.uvs[at * 2 + 1]] = [angle * unrolledAt * side, high];
				return at;
			}));
			for (let i = 0; i < count; i++) {
				const [a, b, c, d] = [
					rows[0][i],
					rows[0][i + 1],
					rows[1][i + 1],
					rows[1][i]
				];
				const faces = isInside ? [[
					b,
					a,
					d
				], [
					b,
					d,
					c
				]] : [[
					a,
					b,
					c
				], [
					a,
					c,
					d
				]];
				if (r0 > 1e-9) sheet.index.push(...faces[0]);
				if (r1 > 1e-9) sheet.index.push(...faces[1]);
			}
		}
	}
	/** What other makers have made, but for what of it is within some convex outlines in plan. */
	addOutside(meshes, holes) {
		for (const { material, positions, normals, uvs, index } of meshes) {
			const sheet = this.sheet(material);
			const cornerOf = (i) => [
				positions[i * 3],
				-positions[i * 3 + 2],
				positions[i * 3 + 1],
				...[
					0,
					1,
					2
				].map((k) => normals[i * 4 + k] / 127),
				uvs[i * 2],
				uvs[i * 2 + 1]
			];
			for (let i = 0; i < index.length; i += 3) for (const piece of cutOut([
				0,
				1,
				2
			].map((k) => cornerOf(index[i + k])), holes)) for (let k = 2; k < piece.length; k++) for (const [x, y, z, nx, ny, nz, u, v] of [
				piece[0],
				piece[k - 1],
				piece[k]
			]) sheet.drawn(x, z, -y, nx, ny, nz, u, v);
		}
	}
	/** How long the index of each material is so far. */
	*counts() {
		for (const [material, { index }] of this.sheets) yield [material, index.length];
	}
	finish() {
		return [...this.sheets].filter(([, { index }]) => index.length > 0).map(([material, { corners, positions, normals, uvs, index }]) => {
			const light = new Uint8Array(corners * 4);
			for (let i = 3; i < light.length; i += 4) light[i] = 255;
			return {
				material,
				positions: positions.slice(0, corners * 3),
				normals: normals.slice(0, corners * 4),
				uvs: uvs.slice(0, corners * 2),
				light,
				index: Uint32Array.from(index)
			};
		});
	}
};
// ../edsaperia/castle/src/castle/housePlants.ts
/** Walls so near the front gate have a plant before any other. */
var BY_GATE = 7;
/** The wall nearest the front gate, within reach of `BY_GATE`, that a plant starts from: the first to have one. */
function wallByGate(walls, gate, mayStart) {
	const far = ({ from, to }) => Math.hypot((from[0] + to[0]) / 2 - gate[0], (from[1] + to[1]) / 2 - gate[1]);
	return [...walls.values()].filter((wall) => wall.floor === 1 && wall.length > .9 && far(wall) < BY_GATE && mayStart(wall)).sort((a, b) => far(a) - far(b))[0];
}
PIER - HALF_WALL + .02;
// ../edsaperia/castle/src/castle/features/lamps.ts
var lamps = feature({
	name: "lamps",
	make(castle) {
		const { plan } = castle;
		if (plantOf(plan.recipe.house) !== "vine") return placeLamps(castle);
		const { edge: [p, q] } = plan.gates[0];
		const plantWall = wallByGate(outerWalls(castle), [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], (wall) => wall.holes.length === 0 && isOnGround(wall, castle) && !isRoom(castle.storeys.at(1, wall.cell)));
		return placeLamps({
			...castle,
			plantWall
		});
	},
	lights: (own) => own
});
// ../edsaperia/castle/src/castle/pits.ts
/** The corners of a square of a cell's, turned as the cell is, by half its side. */
function squareIn(centre, outline, half) {
	return outline.map(([x, y]) => {
		const share = half * Math.SQRT2 / Math.hypot(x - centre[0], y - centre[1]);
		return [centre[0] + (x - centre[0]) * share, centre[1] + (y - centre[1]) * share];
	});
}
// ../edsaperia/castle/src/castle/lightWells.ts
/** The kerb: how wide, and how high over the court. */
var KERB = {
	wide: metres(.24),
	high: metres(.24)
};
/** The railings on it reach so high over the kerb: a tall person's chest. */
var RAILS_HIGH = metres(1.15);
/** The shaft's stone hangs so far below the crown of the vault, clear of its ribs where they are cut. */
var BELOW_CROWN = .36;
/** The top of a vault over the floor it stands on, near enough. */
var CROWN = FLOOR$3 - .1;
var wellsOf = ({ plan, cells }) => (plan.underground?.lightWells ?? []).map((well) => {
	const { outline } = cells.get(well.cell).cell;
	return {
		well,
		mouth: squareIn(well.at, outline, well.half),
		kerb: squareIn(well.at, outline, well.half + KERB.wide),
		cut: squareIn(well.at, outline, well.half + KERB.wide / 2),
		foot: CROWN - FLOOR$3 - BELOW_CROWN
	};
});
/** The shaft, from below the vault of the room under it to the ground, and the kerb round its mouth in the court. */
function buildWell({ mouth, kerb, foot }, room, court) {
	mouth.forEach((from, i) => {
		const [near, far] = [frameOf$1(from, mouth[(i + 1) % mouth.length], 0), frameOf$1(kerb[(i + 1) % kerb.length], kerb[i], 0)];
		panel(court, "Ashlar wall", near, 0, near.length, 0, foot, KERB.high);
		panel(room, "Carved stone", far, 0, far.length, 0, foot, CROWN - FLOOR$3);
		const [a, b, c, d] = [
			near.at(0, 0, foot),
			near.at(near.length, 0, foot),
			far.at(0, 0, foot),
			far.at(far.length, 0, foot)
		];
		room.face("Carved stone", [
			a,
			b,
			c,
			d
		]);
		panel(court, "Carved stone", far, 0, far.length, 0, -OVER_ROOM, KERB.high);
		court.face("Carved stone", [
			near.at(near.length, 0, KERB.high),
			near.at(0, 0, KERB.high),
			far.at(far.length, 0, KERB.high),
			far.at(0, 0, KERB.high)
		]);
	});
	kerb.forEach((from, i) => {
		const frame = frameOf$1(kerb[(i + 1) % kerb.length], from, 0);
		bar(room, "Carved stone", frame, [-.03, frame.length + .03], [0, .03], [foot, foot + .07], { under: true });
	});
}
/** The railings on the kerbs. */
function railWells(wells) {
	const models = [];
	const numbers = /* @__PURE__ */ new Map();
	const pieces = [];
	for (const { mouth } of wells) mouth.forEach((from, i) => {
		const { at, length } = frameOf$1(from, mouth[(i + 1) % mouth.length], 0);
		const width = length + KERB.wide;
		const model = {
			kind: "Railings",
			width,
			length: RAILS_HIGH,
			version: 0,
			railing: {
				kind: "railings",
				hasBase: false,
				way: null
			}
		};
		const key = modelKey(model);
		if (!numbers.has(key)) numbers.set(key, models.push(model) - 1);
		const [[x, y], [ox, oy]] = [at(length / 2, -KERB.wide / 2, 0), at(length / 2, 0, 0)];
		pieces.push({
			model: numbers.get(key),
			room: "",
			at: [
				x,
				y,
				KERB.high
			],
			facing: Exact.atan2(y - oy, x - ox),
			block: {
				width,
				from: -RAILINGS.bar,
				to: RAILINGS.bar,
				height: RAILS_HIGH
			}
		});
	});
	return {
		models,
		pieces
	};
}
// ../edsaperia/castle/src/castle/features/lightWells.ts
var lightWells = feature({
	name: "light wells",
	make({ storeys, inRoom, outsideAt, standOnGround }) {
		const shapes = wellsOf(storeys);
		for (const shape of shapes) {
			buildWell(shape, inRoom(shape.well.room), outsideAt(shape.well.at));
			standOnGround(shape.well.at);
		}
		const wells = shapes.map(({ well: { room, at, half } }) => ({
			room,
			at,
			half,
			floor: (storeys.plan.rooms.find(({ id }) => id === room).floor - 1) * 2
		}));
		return {
			...railWells(shapes),
			wells
		};
	}
});
// ../edsaperia/castle/src/machines/machine.ts
/**
* Every kind of part there is, with what it gives when it goes. They are shared by all the machines, and each is to be of
* use in at least two castles. `works` is what a machine is for, which the castle has already: a drawbridge, a grille.
*/
var PART_KINDS = {
	weight: "pulling",
	"water wheel": "turning",
	treadwheel: "turning",
	fire: "heat",
	flue: "smoke",
	cog: "turning",
	pendulum: "turning",
	shaft: "turning",
	drum: "pulling",
	pulley: "pulling",
	lever: "pulling",
	sluice: "water",
	pipe: "water",
	basin: "water",
	bell: "sound",
	hands: "turning",
	works: void 0
};
/** What is wrong with a machine as it is written down, one line for each. */
function machineRefusals({ name, parts }) {
	const found = [];
	const byId = new Map(parts.map((part) => [part.id, part]));
	if (!parts.length) found.push(`The ${name} has no parts.`);
	if (byId.size < parts.length) found.push(`Two parts of the ${name} have the same name.`);
	for (const { id, needs = [], by = [], back, rests, ends, rate, starts = 0 } of parts) {
		const drivers = by.map((one) => byId.get(one));
		for (const one of by) if (!byId.has(one)) found.push(`The ${id} is driven by the ${one}, which is not there.`);
		for (const need of needs) if (!drivers.some((one) => one && (one.gives ?? PART_KINDS[one.kind]) === need)) found.push(`The ${id} needs ${need}, and nothing gives it.`);
		if (by.length && !needs.length) found.push(`The ${id} is driven, and does not say what it needs.`);
		if (back !== void 0 && !ends) found.push(`The ${id} goes back, and has no ends.`);
		if (rests !== void 0 && (!ends || back !== void 0 || rests < 0)) found.push(`The ${id} goes to and fro, and has no ends, or goes back by itself.`);
		if (ends && (rate < 0 || starts < 0 || starts > 1)) found.push(`The ${id} goes from 0 to 1, and not so.`);
	}
	if (!found.length && drivenOrder(parts).length < parts.length) found.push(`The ${name} drives itself.`);
	return found;
}
/** The parts with each after all that drive it. Those in a ring are left out. */
function drivenOrder(parts) {
	const order = [];
	const done = /* @__PURE__ */ new Set();
	for (let left = [...parts]; left.length;) {
		const next = left.filter(({ by = [] }) => by.every((one) => done.has(one)));
		if (!next.length) break;
		for (const part of next) {
			order.push(part);
			done.add(part.id);
		}
		left = left.filter((part) => !next.includes(part));
	}
	return order;
}
// ../edsaperia/castle/src/castle/machines/lift.ts
/** Half its floor's side, clear of the piers at the shaft's corners; and how far up from the floor it stands at its foot. */
var LIFT = {
	half: .6,
	step: .05,
	weight: .075,
	hangs: .74,
	wheel: .08
};
STEP_HEIGHT / 2 / .55;
// ../edsaperia/castle/src/castle/machines/mill.ts
/** The wheel's radius. It dips so far into the river, whose water is a unit down. */
var WHEEL = { radius: 1.75 };
/** The chain goes out through the wall so far beside the wheel's middle, so high, over a pulley so far in from it; and comes down to the sluice's windlass, so far over its middle. */
var CHAIN = {
	along: .76,
	high: 1.6,
	deep: .27,
	radius: .09,
	windlass: 1.47
};
/** It is wound in from end to end at this pace, and runs out as fast as this. */
var WINDS = {
	rate: .25,
	ends: true,
	back: 1.6
};
/** How fast the river turns the wheel, in radians in a second. */
var SPEED = .7;
/** The hand wheel by the stones and its chain, which holds the sluice up: over a pulley, along to the sluice's side if that is the other, and out. */
function chainTo(wall, side, hand) {
	const inside = {
		room: wall.room.id,
		yaw: Exact.atan2(wall.inwards[0], -wall.inwards[1])
	};
	const { along, high, deep, radius } = CHAIN;
	const [wheel, over, across] = [
		before$1(wall, hand * MILL.hand.aside, MILL.hand.deep, MILL.hand.high),
		before$1(wall, hand * along, deep, high),
		before$1(wall, side * along, deep, high)
	];
	const chained = (by) => ({
		needs: ["pulling"],
		by: [by],
		after: .05,
		...WINDS
	});
	return [
		{
			id: "hand wheel",
			kind: "drum",
			what: "hand wheel",
			room: wall.room.id,
			at: wheel,
			yaw: facing$1(wall.inwards),
			size: MILL.hand.radius,
			...WINDS
		},
		{
			id: "hand pulley",
			kind: "pulley",
			...inside,
			at: over,
			to: wheel,
			size: radius,
			...chained("hand wheel")
		},
		...side === hand ? [] : [{
			id: "far pulley",
			kind: "pulley",
			...inside,
			at: across,
			to: over,
			size: radius,
			...chained("hand pulley")
		}],
		{
			id: "chain out",
			kind: "pulley",
			what: "chain",
			...inside,
			at: before$1(wall, side * along, -HALF_WALL, high),
			to: across,
			size: radius,
			...chained(side === hand ? "hand pulley" : "far pulley")
		},
		{
			id: "sluice chain",
			kind: "pulley",
			what: "chain",
			room: null,
			yaw: inside.yaw,
			at: before$1(wall, side * SLUICE.along, SLUICE.out, -1.05 + CHAIN.windlass),
			to: before$1(wall, side * along, -HALF_WALL, high),
			size: radius,
			...chained("chain out")
		}
	];
}
// ../edsaperia/castle/src/castle/machines/makers.ts
var MAKERS = [{
	name: "mill",
	canBe: (storeys) => storeys.plan.channel !== void 0 && millWallOf(storeys) !== void 0,
	make({ plan, storeys }) {
		const wall = millWallOf(storeys);
		if (!wall || !plan.channel) return void 0;
		const outwards = [-wall.inwards[0], -wall.inwards[1]];
		const out = -WHEEL_OUT;
		const side = sluiceSide(storeys, wall);
		const hand = handSide(storeys, wall);
		const speed = SPEED * (side ?? 1);
		const parts = [];
		if (side && hand) parts.push(...chainTo(wall, side, hand));
		if (side) parts.push({
			id: "sluice",
			kind: "sluice",
			room: null,
			at: before$1(wall, side * SLUICE.along, out, -1.05),
			yaw: facing$1(outwards) + side * Math.PI / 2,
			size: SLUICE.wide,
			rate: .25,
			ends: true,
			back: 1.6,
			...hand ? {
				by: ["sluice chain"],
				needs: ["pulling"],
				after: .15
			} : {}
		});
		const driven = (by) => ({
			by: [by],
			needs: ["turning"]
		});
		const inside = {
			room: wall.room.id,
			yaw: facing$1(wall.inwards)
		};
		parts.push({
			id: "wheel",
			kind: "water wheel",
			room: null,
			at: before$1(wall, 0, out, MILL.axle),
			yaw: facing$1(outwards),
			size: WHEEL.radius,
			rate: speed,
			...side === void 0 ? {} : {
				by: ["sluice"],
				needs: ["water"],
				after: .8
			}
		}, {
			id: "pit wheel",
			kind: "cog",
			what: "pit wheel",
			...inside,
			at: before$1(wall, 0, MILL.pit.deep, MILL.axle),
			size: MILL.pit.radius,
			rate: -speed,
			...driven("wheel"),
			after: .1
		}, {
			id: "upright shaft",
			kind: "shaft",
			what: "mill shaft",
			...inside,
			at: before$1(wall, 0, MILL.stones.deep, 0),
			size: MILL.stones.high,
			rate: -speed * MILL.pit.gain,
			...driven("pit wheel"),
			after: .1
		}, {
			id: "millstones",
			kind: "works",
			what: "millstones",
			...inside,
			at: before$1(wall, 0, MILL.stones.deep, 0),
			size: MILL.stones.radius,
			rate: -speed * MILL.pit.gain,
			...driven("upright shaft"),
			after: .3
		}, ...wall.hasHoist ? [{
			id: "sack hoist",
			kind: "works",
			what: "sack hoist",
			...inside,
			at: before$1(wall, 0, MILL.hoist.deep, 0),
			size: MILL.hoist.high,
			rate: .09,
			...driven("upright shaft"),
			after: .3
		}] : []);
		if (side) parts.push(...standingWater(storeys));
		return {
			name: "mill",
			parts
		};
	}
}];
var makersOf = (asked) => MAKERS.filter(({ name, goesWith }) => asked === "all" || asked === name || asked === goesWith);
// ../edsaperia/castle/src/castle/features/machines.ts
var machines = feature({
	name: "machines",
	make: (castle) => {
		const { drawnBridges, storeys } = castle;
		const bridges = drawnBridges.map((bridge) => bridgeWorks(bridge, (id) => isIndoors(storeys.plan.rooms.find((room) => room.id === id))));
		return [...makersOf(castle.plan.recipe.machine).map((maker) => maker.make(castle)), ...bridges].flatMap((made) => {
			if (!made) return [];
			const refusals = machineRefusals(made);
			if (refusals.length) throw new Error(refusals.join(" "));
			return [made];
		});
	}
});
// ../edsaperia/castle/src/castle/undersides.ts
var knownCorners = /* @__PURE__ */ new WeakMap();
/**
* How much further a face over the edge of a vault goes at a corner, for each unit it stands out from the edge, so that
* it meets the next one. In a corner that goes in it is below 0. The edge runs with the vault on its left; `end` is 1 for the end of a side.
*/
function cornersOf({ storeys, undersideAt }, facets, floor) {
	const known = knownCorners.get(facets);
	if (known) return known;
	const [starts, ends] = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Map()];
	for (const { id, sides } of storeys.cells.values()) {
		if (undersideAt(floor, id) !== facets) continue;
		for (const { from, to, beyond } of sides) {
			if (undersideAt(floor, beyond) === facets || isBuilt(storeys.at(floor, beyond))) continue;
			const angle = Exact.atan2(to[1] - from[1], to[0] - from[0]);
			starts.set(pointKey(from), angle);
			ends.set(pointKey(to), angle);
		}
	}
	const found = (corner, from, to, end) => {
		const other = (end > 0 ? starts : ends).get(corner);
		if (other === void 0) return 0;
		const own = Exact.atan2(to[1] - from[1], to[0] - from[0]);
		const turn = Exact.atan2(Exact.sin((other - own) * end), Exact.cos((other - own) * end));
		return Math.abs(turn) < 2.5 ? Exact.tan(turn / 2) : 0;
	};
	knownCorners.set(facets, found);
	return found;
}
/** A cell's share of a vault or a corbel over it, and the face over its open sides. */
function buildUnderside(castle, { id, centre, cell, sides }, floor, facets) {
	const { storeys } = castle;
	const maker = castle.outsideAt(centre);
	undersideOf(maker, facets, centre, cell.outline);
	const corners = cornersOf(castle, facets, floor);
	for (const { from, to, beyond } of sides) {
		castle.takeWall({
			from,
			to,
			low: Math.min(heightOver(facets, from), heightOver(facets, to)),
			high: floor * FLOOR$3
		});
		if (castle.undersideAt(floor, beyond) === facets) continue;
		const over = storeys.at(floor + 1, beyond);
		const out = isBuilt(storeys.at(floor + 1, id)) && over !== "solid" && !(isRoom(over) && over.floor === floor + 1) ? HALF_WALL : 0;
		for (let on = floor; on >= Math.min(1, floor) && !isBuilt(storeys.at(on, id)); on--) {
			if (isBuilt(storeys.at(on, beyond)) || on < 1 && !storeys.isOverChannel(beyond) && storeys.isInside(beyond)) continue;
			faceOver(maker, facets, from, to, on <= 1 ? -1e400 : (on - 1) * FLOOR$3, on * FLOOR$3, out, [corners(pointKey(from), from, to, -1), corners(pointKey(to), from, to, 1)].map((share) => share * out));
		}
	}
}
// ../edsaperia/castle/src/castle/features/overChannel.ts
/** They are asked for twice, and an underside is known by its facets. */
var known = /* @__PURE__ */ new WeakMap();
function spansOf(storeys) {
	if (!known.has(storeys)) known.set(storeys, spansOver(storeys));
	return known.get(storeys);
}
var overChannel = feature({
	name: "over a channel",
	vaults: ({ storeys }) => spansOf(storeys).map(({ cells, facets }) => ({
		floor: storeys.plan.channel.lowest - 1,
		cells,
		facets
	})),
	make(castle) {
		const { storeys } = castle;
		const { plan } = storeys;
		const spans = spansOf(storeys);
		const { channel } = plan;
		if (!channel) return;
		const { water, bed } = depthsOf(channel.kind);
		const done = /* @__PURE__ */ new Set();
		for (const { cells, facets, piers, springing } of spans) {
			if (channel.lowest === 1) for (const id of cells) buildUnderside(castle, storeys.cells.get(id), 0, facets);
			for (const at of piers) {
				if (done.has(pointKey(at))) continue;
				done.add(pointKey(at));
				const foot = channel.kind === "river" ? .3 - water : 1.4 - bed;
				const profile = [
					[HALF_BAND + .18, -bed - 1],
					[HALF_BAND + .18, foot - .12],
					[HALF_BAND, foot],
					...shaft(HALF_BAND, foot, springing + .02).slice(3)
				];
				pier(castle.outsideAt(at), "Carved stone", {
					at,
					from: 0,
					to: 2 * Math.PI
				}, 0, profile);
			}
		}
		for (const id of channel.cells) for (const { from, to, beyond, length } of storeys.cells.get(id).sides) {
			if (storeys.isOverChannel(beyond) || !storeys.isInside(beyond)) continue;
			const isWalled = !isBuilt(storeys.at(1, id)) && isBuilt(storeys.at(1, beyond));
			panel(castle.outsideAt(from), "Ashlar wall", frameOf$1(from, to, 0), 0, length, isWalled ? HALF_WALL : 0, -3.4, isWalled ? -FOOTING$1 : 0);
		}
	}
});
// ../edsaperia/castle/src/castle/flights.ts
/** A tilted square's half side. */
var HALF_CELL = Math.SQRT2 * (1 + Math.SQRT2) / 4;
/** The stone under a step or a landing. */
var DEEP = .16;
/** Steps on each side; a flight goes along two. */
var STEPS$1 = 10;
/** Where a balustrade stands on a square cell's side towards `out`, from its middle. */
var EDGE = HALF_CELL - .06;
/**
* One storey's climb, over three square cells round a corner, from the floor at `base` to the next. The middle of the
* stairwell is on the side of the corner that both runs are nearest. `isInOpen` is for one with no walls to hold it.
*/
function openFlight(maker, guard, [first, corner, last], middle, base, isInOpen) {
	const run = (centre, way, low) => {
		const left = leftOf$1(way);
		const inner = (middle[0] - centre[0]) * left[0] + (middle[1] - centre[1]) * left[1] > 0 ? 1 : -1;
		const outer = -inner * (isInOpen ? HALF_CELL : HALF_CELL - HALF_WALL);
		const [near, far] = inner > 0 ? [outer, HALF_CELL] : [-HALF_CELL, outer];
		const at = (s, side, z) => [
			centre[0] + way[0] * s + left[0] * side,
			centre[1] + way[1] * s + left[1] * side,
			z
		];
		const rise = FLOOR$3 / 2;
		const tread = 2 * HALF_CELL / STEPS$1;
		for (let i = 0; i < STEPS$1; i++) {
			const [s, t] = [-HALF_CELL + i * tread, -HALF_CELL + (i + 1) * tread];
			const [below, top] = [low + i * rise / STEPS$1, low + (i + 1) * rise / STEPS$1];
			maker.face("Carved stone", [
				at(s, far, below),
				at(s, near, below),
				at(s, near, top),
				at(s, far, top)
			]);
			maker.face("Carved stone", [
				at(s, far, top),
				at(s, near, top),
				at(t, near, top),
				at(t, far, top)
			]);
			const foot = (z) => z - DEEP;
			maker.face("Carved stone", [
				at(t, far, foot(top)),
				at(s, far, foot(below)),
				at(s, far, top),
				at(t, far, top)
			]);
			maker.face("Carved stone", [
				at(s, near, foot(below)),
				at(t, near, foot(top)),
				at(t, near, top),
				at(s, near, top)
			]);
		}
		maker.face("Carved stone", [
			at(-HALF_CELL, near, low - DEEP),
			at(-HALF_CELL, far, low - DEEP),
			at(HALF_CELL, far, low + rise - DEEP),
			at(HALF_CELL, near, low + rise - DEEP)
		]);
		const step = rise / STEPS$1;
		for (const side of isInOpen ? [-1, 1] : [inner]) guard(at(-HALF_CELL, side * EDGE, low + step / 2), at(HALF_CELL, side * EDGE, low + rise + step / 2));
	};
	run(first, direction(first, corner), base);
	const halfWay = base + FLOOR$3 / 2;
	slab(maker, corner, direction(first, corner), halfWay);
	run(last, direction(corner, last), halfWay);
	if (!isInOpen) return;
	const [on, aside] = [direction(first, corner), direction(last, corner)];
	for (const out of [on, aside]) guardSide(guard, corner, out, halfWay);
}
/** The level floor inside a sunken hall's door, past the piers beside it, and how far short of the cell's far side the steps end. */
var INSIDE_DOOR = .25;
var SHORT_OF_END = .06;
/**
* The steps down into a sunken hall over one square cell, from a door in the side it is seen from: `ends` says at each
* end of that side whether the steps' own side there is open to the hall.
*/
function sunkenSteps(maker, guard, { at, length }, depth, ends) {
	const count = Math.round(depth * STEPS$1 * 2 / FLOOR$3);
	const [rise, tread] = [depth / count, (length - INSIDE_DOOR - SHORT_OF_END) / (count - 1)];
	const noseOf = (i) => INSIDE_DOOR + i * tread;
	const level = (from, to, z) => maker.face("Carved stone", [
		at(0, from, z),
		at(length, from, z),
		at(length, to, z),
		at(0, to, z)
	]);
	const cheeks = (from, to, z) => {
		if (ends[0]) maker.face("Ashlar wall", [
			at(0, to, -depth),
			at(0, from, -depth),
			at(0, from, z),
			at(0, to, z)
		]);
		if (ends[1]) maker.face("Ashlar wall", [
			at(length, to, -depth),
			at(length, from, -depth),
			at(length, from, z),
			at(length, to, z)
		].reverse());
	};
	level(0, INSIDE_DOOR, 0);
	cheeks(0, INSIDE_DOOR, 0);
	for (let i = 0; i < count; i++) {
		const [nose, z] = [noseOf(i), -(i + 1) * rise];
		maker.face("Carved stone", [
			at(length, nose, z),
			at(0, nose, z),
			at(0, nose, z + rise),
			at(length, nose, z + rise)
		]);
		level(nose, i < count - 1 ? noseOf(i + 1) : length, i < count - 1 ? z : -depth);
		if (i < count - 1) cheeks(nose, noseOf(i + 1), z);
	}
	ends.forEach((isOpen, k) => {
		const along = k === 0 ? HALF_CELL - EDGE : length - HALF_CELL + EDGE;
		if (isOpen) guard(at(along, INSIDE_DOOR, -rise / 2), at(along, noseOf(count - 1), -depth + rise / 2));
	});
}
/** A balustrade along one side of a square cell, the side towards `out`. */
function guardSide(guard, [x, y], out, height) {
	const n = leftOf$1(out);
	const at = (side) => [
		x + out[0] * EDGE + n[0] * side,
		y + out[1] * EDGE + n[1] * side,
		height
	];
	guard(at(-HALF_CELL), at(HALF_CELL));
}
/** A level square of stone over a whole cell, with its top at `height`. Walls round it cover its edges. */
function slab(maker, centre, way, height) {
	const n = leftOf$1(way);
	const half = HALF_CELL;
	const corners = [
		[-half, -half],
		[half, -half],
		[half, half],
		[-half, half]
	].map(([s, t]) => [centre[0] + way[0] * s + n[0] * t, centre[1] + way[1] * s + n[1] * t]);
	maker.face("Flagstone floor", corners.map(([x, y]) => [
		x,
		y,
		height
	]));
	maker.face("Carved stone", corners.map(([x, y]) => [
		x,
		y,
		height - DEEP
	]).reverse());
	corners.forEach((p, i) => {
		const q = corners[(i + 1) % 4];
		maker.face("Carved stone", [
			[...p, height - DEEP],
			[...q, height - DEEP],
			[...q, height],
			[...p, height]
		]);
	});
}
// ../edsaperia/castle/src/castle/features/stairs.ts
var stairs = feature({
	name: "stairs",
	make(castle) {
		const rails = {
			bays: [],
			posts: []
		};
		for (const stair of castle.storeys.plan.stairs) buildStair(castle, rails, stair);
		buildLandings(castle, rails);
		buildSunkenSteps(castle, rails);
		return rails;
	}
});
/** The steps inside the doors of sunken halls. Where two flights go down side by side there is nothing between them. */
function buildSunkenSteps({ storeys, inRoom }, rails) {
	for (const [id, { depth, steps }] of storeys.sunken) {
		if (!steps) continue;
		const { door: { from, to } } = steps;
		const room = storeys.at(1, id);
		const isOpen = (end) => {
			const side = storeys.cells.get(id).sides.find((one) => one !== steps.door && one !== steps.foot && [one.from, one.to].some((p) => pointKey(p) === pointKey(end)));
			if (storeys.standing(1, id, side).kind !== "clear") return false;
			const beside = storeys.sunken.get(side.beyond)?.steps?.door;
			const [d, e] = [direction(from, to), beside ? direction(beside.from, beside.to) : [0, 0]];
			return !beside || d[0] * e[0] + d[1] * e[1] < .99;
		};
		sunkenSteps(inRoom(room.id), (a, b) => guardBay(rails, room.id, a, b), frameOf$1(from, to, 0), depth, [isOpen(from), isOpen(to)]);
	}
}
/** Which room a stairwell's balustrades are in. */
var wellRoom = ({ storeys }, { isMagic, cells, from }) => isMagic ? "" : storeys.at(from, cells[4]).id;
function wellMaker(castle, well) {
	return well.isMagic ? castle.outsideAt(castle.storeys.cells.get(well.cells[4]).centre) : castle.inRoom(wellRoom(castle, well));
}
/** The deck that a lift comes up to: level with the topmost landing and beside it, with a sill in between the shaft's piers to the lift's own floor. */
function buildDeck(castle, rails, { well, shaft, deck }) {
	const { cells } = castle.storeys;
	const [maker, height] = [wellMaker(castle, well), (well.to - 1) * FLOOR$3];
	const [{ centre, sides }, middle] = [cells.get(deck), cells.get(shaft).centre];
	const way = direction(centre, middle);
	slab(maker, centre, way, height);
	const landing = well.landings.at(-1);
	for (const { beyond } of sides) if (beyond && well.cells.includes(beyond) && beyond !== shaft && beyond !== landing) guardSide((from, to) => guardBay(rails, wellRoom(castle, well), from, to), centre, direction(centre, cells.get(beyond).centre), height);
	const n = leftOf$1(way);
	const at = (along, side, up) => [
		middle[0] - way[0] * along + n[0] * side,
		middle[1] - way[1] * along + n[1] * side,
		up
	];
	const [far, near, half, low] = [
		HALF_CELL,
		LIFT.half + .01,
		LIFT.half + .02,
		height - .16
	];
	maker.face("Carved stone", [
		at(far, -half, height),
		at(near, -half, height),
		at(near, half, height),
		at(far, half, height)
	]);
	maker.face("Carved stone", [
		at(far, half, low),
		at(near, half, low),
		at(near, -half, low),
		at(far, -half, low)
	]);
	for (const [p, q] of [
		[[near, -half], [near, half]],
		[[far, -half], [near, -half]],
		[[near, half], [far, half]]
	]) maker.face("Carved stone", [
		at(p[0], p[1], low),
		at(q[0], q[1], low),
		at(q[0], q[1], height),
		at(p[0], p[1], height)
	]);
}
/** The landings of the open stairwells, but for the lowest, which is on the floor. Where no flight goes on there is a balustrade. */
function buildLandings(castle, rails) {
	const { storeys } = castle;
	const { plan } = storeys;
	const lift = liftPlaceOf(plan);
	for (const well of plan.stairwells) {
		const maker = wellMaker(castle, well);
		well.landings.forEach((id, i) => {
			const floor = well.from + i;
			const { centre, sides } = storeys.cells.get(id);
			const height = (floor - 1) * FLOOR$3;
			const flights = plan.stairs.flatMap(({ kind, bottom, top, over }) => kind !== "flight" ? [] : [...bottom.floor === floor && bottom.cell === id ? [over[0]] : [], ...top.floor === floor && top.cell === id ? [over.at(-1)] : []]);
			const inner = sides.filter(({ beyond }) => beyond !== void 0 && well.cells.includes(beyond));
			const wayTo = (beyond) => direction(centre, storeys.cells.get(beyond).centre);
			if (i > 0) slab(maker, centre, wayTo(inner[0].beyond), height);
			const isDeck = (beyond) => lift?.well === well && floor === well.to && beyond === lift.deck;
			if (i > 0 && !well.isMagic) {
				for (const { beyond } of inner) if (!flights.includes(beyond) && !isDeck(beyond)) guardSide((from, to) => guardBay(rails, wellRoom(castle, well), from, to), centre, wayTo(beyond), height);
			}
		});
		if (lift?.well === well) buildDeck(castle, rails, lift);
	}
}
function buildStair(castle, rails, { kind, room: roomId, bottom, top, over }) {
	const { storeys } = castle;
	const { plan } = storeys;
	const base = (bottom.floor - 1) * FLOOR$3;
	if (kind === "flight") {
		const [first, corner, last] = over.map((id) => storeys.cells.get(id).centre);
		const well = plan.stairwells.find(({ cells }) => cells.includes(bottom.cell));
		openFlight(wellMaker(castle, well), (from, to) => guardBay(rails, wellRoom(castle, well), from, to), [
			first,
			corner,
			last
		], storeys.cells.get(well.cells[4]).centre, base, well.isMagic);
		return;
	}
	const maker = castle.inRoom(roomId);
	const cell = storeys.cells.get(bottom.cell);
	if (kind === "spiral") {
		spiralFlight(maker, cell.cell.outline, cell.centre, landingOf(plan, bottom.floor, cell), base, plan.stairs.some((one) => one.kind === "spiral" && one.bottom.cell === top.cell && one.bottom.floor === top.floor));
		return;
	}
	const middleOf = (floor, id) => {
		const { edge: [p, q] } = plan.openings.find((opening) => opening.floor === floor && opening.between.includes(id) && opening.kind !== "open");
		return {
			middle: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
			width: Math.hypot(q[0] - p[0], q[1] - p[1])
		};
	};
	const lower = plan.rooms.find(({ id }) => id === roomId).cells.find((id) => id !== top.cell);
	const [foot, head] = [middleOf(bottom.floor, lower), middleOf(top.floor, top.cell)];
	straightFlight(maker, foot.middle, head.middle, head.width, base);
}
// ../edsaperia/castle/src/castle/features/walkways.ts
var walkways = feature({
	name: "walkways",
	make(castle) {
		const { plan, storeys, chance, inRoom, outsideAt, drawnBridges, made: { stairs } } = castle;
		const rails = {
			bays: [...stairs.bays, ...bridgeRails(storeys, chance, drawnBridges)],
			posts: [...stairs.posts]
		};
		for (const walkway of plan.walkways) {
			const { kind, over, floor, sides } = walkway;
			const isGallery = kind === "gallery";
			buildWalkway(isGallery ? inRoom(over) : outsideAt(storeys.cells.get(sides[0].cell).centre), rails, isGallery ? over : "", storeys, walkway);
			if (isGallery) continue;
			const deck = (floor - 1) * FLOOR$3;
			for (const { edge: [from, to] } of sides) castle.takeWall({
				from,
				to,
				low: kind === "balcony" ? deck - .55 : 0,
				high: deck + 1.2
			});
			if (kind !== "outsideStair") continue;
			for (const { side, from, to } of stairDeck(walkway).pieces) {
				const { at } = frameOf$1(...sides[side].edge, 0);
				for (let along = from; along < to + .3; along += .35) for (const out of [.25, .6]) castle.standOnGround([at(along, out, 0)[0], at(along, out, 0)[1]]);
			}
		}
		buildArchColumns(castle);
		buildBalustrades(rails, (room, at) => room === "" ? outsideAt(at) : inRoom(room));
		return balustersOf(rails);
	}
});
// ../edsaperia/castle/src/castle/features.ts
var FEATURES = [
	{
		name: "sleepers",
		make: () => ({
			asleep: [],
			pieces: []
		})
	},
	{
		name: "doors",
		make: () => ({
			crossed: [],
			pieces: []
		})
	},
	{
		name: "railings",
		make: () => ({
			pieces: [],
			models: []
		})
	},
	stairs,
	bridgePiers,
	greatArches,
	corbelledTowers,
	overChannel,
	feature({
		name: "wide halls",
		vaults({ storeys }) {
			const { plan } = storeys;
			const found = [];
			for (const room of plan.rooms) {
				if (!isWideHall(plan, room)) continue;
				const { rows, bays, springing, top, widest } = shapeOfHall(plan, storeys, room);
				const facets = bays.flatMap(({ a, b, isEnd }) => vaultFacets(rows, a, b, isEnd, springing, top, widest));
				found.push({
					floor: room.floor + room.floorsHigh - 1,
					cells: room.cells,
					facets
				});
			}
			return found;
		},
		make(castle) {
			const { storeys } = castle;
			const pillars = [];
			const ribs = [];
			const responds = [];
			for (const room of storeys.plan.rooms) {
				if (!isWideHall(storeys.plan, room)) continue;
				const { piers, springing, rows, bays } = shapeOfHall(storeys.plan, storeys, room);
				const foot = (room.floor - 1) * FLOOR$3 - storeys.dropOf(room);
				const maker = castle.inRoom(room.id);
				const style = shaftStyleOf(room, castle.chance);
				const head = wideHead(springing);
				for (const at of piers) {
					const shafts = shaftsIn({
						from: 0,
						to: 2 * Math.PI
					}, WIDE_SHAFTS, head.abacus - foot);
					compoundPier(maker, {
						at,
						from: 0,
						to: 2 * Math.PI
					}, GREAT_PILLAR, {
						base: foot,
						hasFoot: true,
						head: head.abacus - foot,
						springer: head.springer - foot
					}, shafts, style);
					pillars.push({
						room: room.id,
						at,
						foot,
						top: head.abacus,
						springer: head.springer,
						shafts
					});
				}
				const facets = castle.undersideAt(room.floor + room.floorsHigh - 1, room.cells[0]) ?? [];
				const own = new Set(room.cells);
				const { wall } = hallPillars(storeys.plan, storeys, room);
				responds.push(...wall.map((at) => ({
					room: room.id,
					at
				})));
				const cores = coresAt([...piers.map((at) => ({
					at,
					core: shaftReach(GREAT_PILLAR)
				})), ...wall.map((at) => ({
					at,
					core: shaftReach(WALL_PILLAR)
				}))]);
				for (const rib of vaultRibs(rows, bays, facets, springing, (at) => own.has(storeys.cellAt(...at) ?? ""), cores)) {
					drawRib(maker, rib);
					ribs.push({
						...rib,
						room: room.id
					});
				}
			}
			return {
				pillars,
				responds,
				ribs
			};
		}
	}),
	walkways,
	entrances,
	lamps,
	lightWells,
	buttresses,
	machines
];
/** What one feature has made. */
var madeBy = (made, { name }) => made[name];
/** The props of every feature that has some, with its name. */
var propsOf = (made) => FEATURES.flatMap((one) => one.props ? [{
	name: one.name,
	props: one.props(madeBy(made, one))
}] : []);
/** All the lights that features bring. */
var lightsOf = (made) => FEATURES.flatMap((one) => one.lights?.(madeBy(made, one)) ?? []);
// ../edsaperia/castle/src/castle/glassTiles.ts
/** Which of a castle's designs each kind of room has, from 0, the richest; any other kind has the plainest. */
var GLASS_TIER = {
	greatHall: 0,
	topRoom: 0,
	destinationRoom: 0,
	chamber: 1,
	towerRoom: 1,
	gateHall: 1
};
var SHEET = {
	width: 2048,
	height: 2048,
	columns: 12,
	rows: 4,
	/** Clear round each picture, in pixels. */ gutter: 4
};
var MOST_TILES = SHEET.columns * SHEET.rows;
var TILE$1 = {
	width: Math.floor(SHEET.width / SHEET.columns) - 2 * SHEET.gutter,
	height: SHEET.height / SHEET.rows - 2 * SHEET.gutter
};
/** The height over the width of each shape's glass, for each number of panels. */
var TALL = {
	great: (panels) => .52 + .63 * panels,
	light: (panels) => 1.5 * panels
};
var MOST_PANELS = 6;
/** The glass for a window: the shape by its width, and the panels that come nearest to its own proportions. */
function glassFor(width, height, design, version) {
	const shape = width > .7 ? "great" : "light";
	const off = (panels) => Math.abs(Exact.log(TALL[shape](panels) / (height / width)));
	let best = 1;
	for (let panels = 2; panels <= MOST_PANELS; panels++) if (off(panels) < off(best)) best = panels;
	return {
		shape,
		panels: best,
		design,
		version
	};
}
var tileKey = ({ shape, panels, design, version }) => `${shape} ${panels} ${design} ${version}`;
/** Where a tile's picture starts on the sheet, in pixels from its bottom left. */
var tilePlace = (index) => [index % SHEET.columns * Math.floor(SHEET.width / SHEET.columns) + SHEET.gutter, Math.floor(index / SHEET.columns) * (SHEET.height / SHEET.rows) + SHEET.gutter];
/** The sheet's texture coordinates for a place on a tile, from 0 to 1 across and up it. */
function onSheet(index, across, up) {
	const [x, y] = tilePlace(index);
	return [(x + across * TILE$1.width) / SHEET.width, (y + up * TILE$1.height) / SHEET.height];
}
// ../edsaperia/castle/src/castle/litProps.ts
/**
* A corner in the middle of each piece's front, or over it if it lies on the floor, for each piece to be lit as one. The
* light is read back, in the order of the pieces, once they have been lit.
*/
function litProps({ models, pieces }) {
	const corners = pieces.map(({ at: [x, y, z], facing, model, room }) => {
		const { kind, length, door } = models[model];
		const isUpright = AGAINST_WALLS.has(kind) || room === "" || door !== void 0;
		const [nx, ny] = [Exact.cos(facing), Exact.sin(facing)];
		return {
			material: "Rough timber",
			index: /* @__PURE__ */ new Uint32Array(0),
			uvs: /* @__PURE__ */ new Float32Array(2),
			light: /* @__PURE__ */ new Uint8Array(4),
			positions: Float32Array.of(x + (isUpright ? nx * .1 : 0), z + (isUpright ? length / 2 : .1), -(y + (isUpright ? ny * .1 : 0))),
			normals: isUpright ? Int8Array.of(Math.round(nx * 127), 0, Math.round(-ny * 127), 0) : Int8Array.of(0, 127, 0, 0)
		};
	});
	const lit = /* @__PURE__ */ new Map();
	const open = corners.filter((_, i) => pieces[i].room === "");
	pieces.forEach(({ room }, i) => {
		if (room !== "") lit.set(room, [...lit.get(room) ?? [], corners[i]]);
	});
	return {
		lit,
		open,
		light: () => Uint8Array.from(corners.flatMap(({ light }) => [...light]))
	};
}
// ../edsaperia/castle/src/castle/grilles.ts
/** The share of a way that its bars leave open, for light. */
var OPEN_BETWEEN_BARS = .65;
var openShare = ({ kind }) => kind === "open arch" ? 1 : kind === "loose stones" ? 0 : OPEN_BETWEEN_BARS;
/** What a grille is for, each with the most of them in a castle. */
var MOST = {
	court: 4,
	gateHall: 2,
	overlook: 3,
	hall: 3,
	room: 3,
	corridor: 3
};
/** Of two that would do, the one more worth having comes first, but for chance. */
var WORTH$1 = {
	overlook: 4,
	court: 3,
	gateHall: 3,
	hall: 3,
	room: 2,
	corridor: 1.5
};
/** How far they keep from each other on a floor (and never one over another), and from a way between the same two spaces. */
var APART = 4;
var FROM_A_WAY = 3;
/** The dungeon has bars of its own. */
var isOfDungeon = (room) => isJail(room) || isCell(room);
var PASSAGES = [
	"corridor",
	"chamber",
	"gateHall",
	"greatHall",
	"destinationRoom",
	"topRoom"
];
/** What a grille from one space into another would be, or nothing if it would not read well. `isOver` is from up over the first one's floor. */
function useOf(one, other, isOver) {
	const [a, b] = [one.kind, other.kind];
	const has = (kind) => a === kind || b === kind;
	if (isOver) return one.kind === "greatHall" ? {
		use: "overlook",
		kind: "iron gate",
		way: "grille"
	} : void 0;
	if (has("courtyard")) return has("chamber") ? void 0 : {
		use: "court",
		kind: "portcullis",
		way: "greatGrille"
	};
	if (has("gateHall")) return {
		use: "gateHall",
		kind: "portcullis",
		way: "greatGrille"
	};
	if (has("greatHall")) return {
		use: "hall",
		kind: "iron gate",
		way: "greatGrille"
	};
	if (has("topRoom") || has("destinationRoom")) return {
		use: "room",
		kind: "iron gate",
		way: "grille"
	};
	return a === "corridor" && b === "corridor" ? {
		use: "corridor",
		kind: "iron gate",
		way: "grille"
	} : void 0;
}
/** `isTaken` says which walls have something else in them already. */
function chooseGrilles(storeys, chance, isTaken) {
	const { plan } = storeys;
	const middleOf = ([p, q]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
	const pairOf = (one, other) => [one.id, other.id].sort().join(" ");
	/** The ways there are between two spaces already. */
	const joined = /* @__PURE__ */ new Map();
	for (const { floor, between, edge } of plan.openings) {
		const [a, b] = between.map((cell) => storeys.at(floor, cell));
		if (!isRoom(a) || !isRoom(b) || a === b) continue;
		joined.set(pairOf(a, b), [...joined.get(pairOf(a, b)) ?? [], {
			floor,
			at: middleOf(edge)
		}]);
	}
	const found = [];
	for (const one of plan.rooms) {
		if (!isIndoors(one) || !PASSAGES.includes(one.kind) || isOfDungeon(one)) continue;
		for (const cell of one.cells) for (let floor = one.floor; floor <= storeys.topFloorOf(one, cell); floor++) storeys.cells.get(cell).sides.forEach((side, i) => {
			const { beyond, length, from, to } = side;
			const other = storeys.at(floor, beyond);
			if (!beyond || length < 1.5 || !isRoom(other) || other === one || other.floor !== floor) return;
			if (other.kind !== "courtyard" && !(isIndoors(other) && PASSAGES.includes(other.kind) && !isOfDungeon(other))) return;
			const stand = storeys.standing(floor, cell, side);
			if (stand.kind !== "wall" || stand.opening || storeys.opening(floor, cell, beyond) || isTaken(floor, cell, i)) return;
			if (storeys.hasSharpEnd(cell, side) || storeys.hasSharpEnd(beyond, side)) return;
			const isOver = floor > one.floor;
			const wanted = useOf(one, other, isOver);
			if (!wanted) return;
			const [pair, at] = [pairOf(one, other), middleOf([from, to])];
			if (joined.get(pair)?.some((way) => wanted.use !== "court" && !isOver || way.floor === floor && distance(way.at, at) < FROM_A_WAY)) return;
			const { use, kind, way } = wanted;
			const by = WORTH$1[use] * (.5 + chance(`grille ${floor} ${[cell, beyond].sort().join(" ")}`));
			found.push({
				grille: {
					floor,
					between: [cell, beyond],
					edge: [from, to],
					kind,
					way
				},
				use,
				pair,
				rooms: [one.id, other.id],
				at,
				by
			});
		});
	}
	const left = { ...MOST };
	const kept = [];
	for (const next of found.sort((a, b) => b.by - a.by)) {
		if (left[next.use] === 0) continue;
		if (kept.some(({ grille, pair, at }) => pair === next.pair && next.use !== "court" || distance(at, next.at) < (grille.floor === next.grille.floor ? APART : 1))) continue;
		left[next.use]--;
		kept.push(next);
	}
	return kept.map(({ grille }) => grille);
}
// ../edsaperia/castle/src/castle/paving.ts
/** The cells of paving before the gate. */
var PAVED_BEFORE_GATE = 4;
/** Whether a cell in the open has paving on the ground: round the rim of a court, and on the way to each gate. The rest is grass. */
function isPaved(storeys, id) {
	const [court, { centre, sides }] = [storeys.at(1, id), storeys.cells.get(id)];
	if (isRoom(court)) return sides.some(({ beyond }) => {
		const there = storeys.at(1, beyond);
		return there !== court && !(isRoom(there) && there.kind === "cloister");
	});
	return storeys.plan.gates.some(({ edge: [p, q], inward }, i) => {
		const { porch, bridge } = entrancesOf(storeys.plan)[i];
		if (porch || bridge) return false;
		const [dx, dy] = [centre[0] - (p[0] + q[0]) / 2, centre[1] - (p[1] + q[1]) / 2];
		const out = -(dx * inward[0] + dy * inward[1]);
		return out > 0 && out < PAVED_BEFORE_GATE * 1.707 && Math.abs(dx * inward[1] - dy * inward[0]) < .5;
	});
}
// ../edsaperia/castle/src/castle/skyShade.ts
/** The castle as blocks: this fine in plan, and a storey high. */
var FINE = .3;
/** Ways looked in: this many round, at each of these heights above level, in radians. */
var ROUND = 12;
var HEIGHTS = [
	.12,
	.5,
	1.05
];
var FURTHEST = 14;
/** How far off it looks along each way: closely at first, then in longer steps. */
var STEPS = (() => {
	const steps = [FINE];
	while (steps.at(-1) < FURTHEST) steps.push(steps.at(-1) + Math.max(FINE, steps.at(-1) * .35));
	return steps;
})();
/** What the pale stone all round throws back where the sky is hidden. */
var THROWN_BACK = .32;
/** What gets into the darkest corner. */
var DARKEST = .14;
/** A dimming close to a surface: how much of the light goes, and over what distance. */
var FOOT = {
	lost: .38,
	over: .45
};
var LEDGE = {
	lost: .38,
	over: .28
};
/** Low down, less light comes from round about than high up over the roofs and trees. */
var LOW = {
	share: .86,
	until: 9
};
var near = (away, { lost, over }) => 1 - lost * Exact.exp(-Math.max(0, away) / over);
/** Which blocks are stone or a room, to look up quickly. */
var Blocks = class {
	across;
	half;
	storeysHigh;
	filled;
	/** Nothing is over this. */
	highest;
	/** The way across the channel, if there is one, and how far its banks are from its middle. */
	across0;
	across1;
	halfWidth;
	constructor(storeys) {
		const { angle, halfWidth } = storeys.plan.channel ?? {
			angle: 0,
			halfWidth: 0
		};
		[this.across0, this.across1, this.halfWidth] = [
			-Exact.sin(angle),
			Exact.cos(angle),
			halfWidth
		];
		this.half = storeys.plan.footprint.radius + 3;
		this.across = Math.ceil(this.half * 2 / FINE);
		this.storeysHigh = storeys.highest + 1;
		this.highest = this.storeysHigh * FLOOR$3;
		this.filled = new Uint8Array(this.across * this.across * this.storeysHigh);
		const gates = entrancesOf(storeys.plan).filter(({ kind }) => kind !== "plain");
		for (let row = 0; row < this.across; row++) for (let column = 0; column < this.across; column++) {
			const [x, y] = [(column + .5) * FINE - this.half, (row + .5) * FINE - this.half];
			if (gates.some(({ at }) => Math.abs(x - at[0]) < 5 && Math.abs(y - at[1]) < 5)) {
				for (let floor = 1; floor <= storeys.highest; floor++) if (fillsStorey(storeys.plan, x, y, floor)) this.filled[((floor - 1) * this.across + row) * this.across + column] = 1;
			}
			const cell = storeys.cellAt(x, y);
			if (!cell) continue;
			for (let floor = 1; floor <= storeys.highest; floor++) if (isBuilt(storeys.at(floor, cell))) this.filled[((floor - 1) * this.across + row) * this.across + column] = 1;
		}
	}
	/** Whether a place is over a river or a gorge, whose sides are taken as upright. */
	isInChannel(x, y) {
		return Math.abs(x * this.across0 + y * this.across1) < this.halfWidth;
	}
	isFilled(x, y, z) {
		if (z < 0) return !this.isInChannel(x, y);
		const column = Math.floor((x + this.half) / FINE);
		const row = Math.floor((y + this.half) / FINE);
		const storey = Math.floor(z / FLOOR$3);
		if (storey >= this.storeysHigh || column < 0 || row < 0 || column >= this.across || row >= this.across) return false;
		return this.filled[(storey * this.across + row) * this.across + column] === 1;
	}
	/** Whether anything stands along a way from a place, as far as it is looked: the steps along it as `WAYS` has them. */
	isHiddenAlong(px, py, pz, { xs, ys, zs }) {
		for (let k = 0; k < xs.length; k++) {
			const height = pz + zs[k];
			if (height > this.highest) return false;
			if (this.isFilled(px + xs[k], py + ys[k], height)) return true;
		}
		return false;
	}
	/** The top of what is under a place, or the ground. */
	floorUnder(x, y, z) {
		let storey = Math.floor(Math.max(0, z + .05) / FLOOR$3);
		while (storey > 0 && !this.isFilled(x, y, storey * FLOOR$3 - .1)) storey--;
		return storey * FLOOR$3;
	}
	/** The top of the stone that goes up from a place. */
	topOver(x, y, z) {
		let storey = Math.floor(Math.max(0, z - .05) / FLOOR$3);
		while (this.isFilled(x, y, storey * FLOOR$3 + .1)) storey++;
		return storey * FLOOR$3;
	}
};
var WAYS = HEIGHTS.flatMap((up, j) => Array.from({ length: ROUND }, (_, i) => {
	const turn = (i + j / HEIGHTS.length) / ROUND * 2 * Math.PI;
	const [x, y, z] = [
		Exact.cos(turn) * Exact.cos(up),
		Exact.sin(turn) * Exact.cos(up),
		Exact.sin(up)
	];
	return {
		x,
		y,
		z,
		weight: Exact.cos(up),
		xs: Float64Array.from(STEPS, (far) => x * far),
		ys: Float64Array.from(STEPS, (far) => y * far),
		zs: Float64Array.from(STEPS, (far) => z * far)
	};
}));
/** The share of the sky, as it counts for a face that way, that is not hidden from a place. */
function skySeen(blocks, px, py, pz, nx, ny, nz) {
	let seen = 0;
	let all = 0;
	for (let i = 0; i < WAYS.length; i++) {
		const way = WAYS[i];
		const facing = way.x * nx + way.y * ny + way.z * nz;
		const weight = way.weight * (Math.max(0, facing) + .08);
		all += weight;
		if (facing < -.15) continue;
		if (!blocks.isHiddenAlong(px, py, pz, way)) seen += weight;
	}
	return seen / all;
}
/** The ways a face can look, as far as the sky it sees goes: eight round, up and down. */
var FACINGS = [
	...Array.from({ length: 8 }, (_, i) => [
		Exact.cos(i * Math.PI / 4),
		Exact.sin(i * Math.PI / 4),
		0
	]),
	[
		0,
		0,
		1
	],
	[
		0,
		0,
		-1
	]
];
/** Writes each outside corner's share of the sky's light, in place of all of it. */
function shadeOutside(outside, storeys) {
	const blocks = new Blocks(storeys);
	const known = /* @__PURE__ */ new Map();
	for (const { material, positions, normals, light } of outside.flat()) {
		const isPlant = material === "Ledge plants" || material === "Flowers" || material === "Climbers";
		for (let i = 0; i < positions.length / 3; i++) {
			const x = positions[i * 3];
			const y = -positions[i * 3 + 2];
			const z = positions[i * 3 + 1] + (isPlant ? .3 : 0);
			const nx = isPlant ? 0 : normals[i * 4] / 127;
			const ny = isPlant ? 0 : -normals[i * 4 + 2] / 127;
			const nz = isPlant ? 1 : normals[i * 4 + 1] / 127;
			const px = x + nx * .36;
			const py = y + ny * .36;
			const pz = z > -.7 ? Math.max(.05, z + nz * .1) : z + nz * .1;
			const facing = nz > .6 ? 8 : nz < -.6 ? 9 : (Math.round(Exact.atan2(ny, nx) / (Math.PI / 4)) + 8) % 8;
			const column = Math.round(px * 2) + 128;
			const row = Math.round(py * 2) + 128;
			const storey = Math.round(pz * 1.5);
			const key = ((column * 256 + row) * 128 + storey) * 10 + facing;
			let seen = known.get(key);
			if (seen === void 0) known.set(key, seen = skySeen(blocks, px, py, pz, ...FACINGS[facing]));
			let share = THROWN_BACK + .6799999999999999 * seen;
			if (Math.abs(nz) < .5) {
				if (z > -.7) share *= near(z - blocks.floorUnder(px, py, z), FOOT);
				const under = blocks.topOver(x - nx * .36, y - ny * .36, z) - LEDGE$3.deep - z;
				if (under > -.01) share *= near(under, LEDGE);
			}
			share *= LOW.share + (1 - LOW.share) * Math.min(1, Math.max(0, z) / LOW.until);
			light[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(DARKEST, share)));
		}
	}
}
// ../edsaperia/castle/src/castle/plantPictures.ts
var TILE = 192;
/** The tiles of each plant, counted from the bottom left along each row. */
var PLANT_TILES = {
	grass: [0, 1],
	shrub: [2],
	flowers: [3],
	"hanging ivy": [4, 5]
};
/** A tile's left, bottom, width and height as texture coordinates, a little inside its edges. */
function plantBox(tile) {
	const spare = 1 / TILE;
	return [
		(tile % 4 + spare) / 4,
		(Math.floor(tile / 4) + spare) / 2,
		(1 - 2 * spare) / 4,
		(1 - 2 * spare) / 2
	];
}
// ../edsaperia/castle/src/castle/ruins.ts
/** A course of broken stone, and about how long its stones are. */
var COURSE = .13;
var STONE = .23;
/**
* A wall-top broken down to an uneven line, from `start` high at one end to `finish` at the other, in whole courses. The
* ends of two that meet are the same height if both are given the same number.
*/
function brokenWall(maker, frame, start, finish, roll, thickness = PARAPET_THICKNESS) {
	const count = Math.max(2, Math.round(frame.length / STONE));
	for (let k = 0; k < count; k++) {
		const share = (k + .5) / count;
		const rough = ((roll(k) - .5) * .5 - .1) * Exact.sin(share * Math.PI);
		const height = Math.max(1, Math.round((start + (finish - start) * share + rough) / COURSE)) * COURSE;
		bar(maker, "Ashlar wall", frame, [k / count * frame.length, (k + 1) / count * frame.length], [0, thickness], [0, height], {
			back: true,
			ends: true
		});
	}
}
/** A stone lying where it fell: a squared block, tipped, sunk a little into the ground. */
function fallenStone(maker, [x, y], base, size, turn, tip) {
	const [long, wide, high] = [
		size,
		size * .7,
		size * .55
	];
	const [cos, sin, up, over] = [
		Exact.cos(turn),
		Exact.sin(turn),
		Exact.cos(tip),
		Exact.sin(tip)
	];
	const corner = (a, b, c) => {
		const [across, z] = [(b * wide * up - c * high * over) / 2, (b * wide * over + c * high * up) / 2];
		return [
			x + a * long * cos / 2 - across * sin,
			y + a * long * sin / 2 + across * cos,
			base + z + high * .3
		];
	};
	for (const face of [
		[
			[
				1,
				-1,
				-1
			],
			[
				1,
				1,
				-1
			],
			[
				1,
				1,
				1
			],
			[
				1,
				-1,
				1
			]
		],
		[
			[
				-1,
				1,
				-1
			],
			[
				-1,
				-1,
				-1
			],
			[
				-1,
				-1,
				1
			],
			[
				-1,
				1,
				1
			]
		],
		[
			[
				1,
				1,
				-1
			],
			[
				-1,
				1,
				-1
			],
			[
				-1,
				1,
				1
			],
			[
				1,
				1,
				1
			]
		],
		[
			[
				-1,
				-1,
				-1
			],
			[
				1,
				-1,
				-1
			],
			[
				1,
				-1,
				1
			],
			[
				-1,
				-1,
				1
			]
		],
		[
			[
				-1,
				-1,
				1
			],
			[
				1,
				-1,
				1
			],
			[
				1,
				1,
				1
			],
			[
				-1,
				1,
				1
			]
		]
	]) maker.face("Ashlar wall", face.map(([a, b, c]) => corner(a, b, c)));
}
/** A plant's picture on an upright sheet, from `left` to `right` along its foot. The material shows both sides of it. */
function sheet(maker, [lx, ly], [rx, ry], z, high, tile) {
	const [u, v, w, h] = plantBox(tile);
	const spots = [
		[u, v],
		[u + w, v],
		[u + w, v + h],
		[u, v + h]
	];
	maker.picture("Ledge plants", [
		[
			lx,
			ly,
			z
		],
		[
			rx,
			ry,
			z
		],
		[
			rx,
			ry,
			z + high
		],
		[
			lx,
			ly,
			z + high
		]
	], (k) => spots[k]);
}
/** A tuft or a shrub standing free, on two sheets that cross. `roll` is from 0 to 1. */
function growTuft(maker, plant, [x, y, z], size, roll) {
	const tiles = PLANT_TILES[plant];
	const tile = tiles[Math.floor(roll * 97) % tiles.length];
	for (const turn of [roll * Math.PI, roll * Math.PI + Math.PI / 2]) {
		const [dx, dy] = [Exact.cos(turn) * size / 2, Exact.sin(turn) * size / 2];
		sheet(maker, [x - dx, y - dy], [x + dx, y + dy], z, size, tile);
	}
}
/** Ivy that hangs from `z` flat against a wall, out from it a little so that its leaves stand clear. */
function hangIvy(maker, frame, along, out, z, wide, high, roll) {
	const tiles = PLANT_TILES["hanging ivy"];
	const tile = tiles[Math.floor(roll * 97) % tiles.length];
	const foot = z - high;
	const [left, right] = [frame.at(along + wide / 2, out, foot), frame.at(along - wide / 2, out, foot)];
	sheet(maker, [left[0], left[1]], [right[0], right[1]], left[2], high, tile);
}
// ../edsaperia/castle/src/castle/sleepers.ts
var ASLEEP = {
	/** So many rooms of a castle have somebody asleep in them. */
	most: 3,
	/** And so many at least, where there are beds for them. */
	least: 2,
	/** How much of the day still gets in where the curtains are drawn. */
	letsIn: .05,
	/** And how much of all the light that gets in there, by the doors too, is left: the day is so much lighter everywhere else (`DAY_INDOORS`). */
	dark: .22,
	/** Clear of walls and of what is taller than `under` round where one hangs: their ears are over the rest. */
	clear: metres(.62),
	under: metres(1),
	/** And so far from a lamp or a fire on the wall. */
	fromFire: metres(1.6),
	/** How far a curtain goes past its window at each side, over its top and below its sill. */
	over: {
		side: metres(.16),
		top: metres(.16),
		foot: metres(.22)
	}
};
/** Those who sleep in a dark room, behind its drawn curtains: all of them but one in the light of the top room, by his bell. */
var inTheDark = (asleep) => asleep.filter(({ isInLight }) => !isInLight);
metres(.62), metres(.54), metres(.5), metres(.32);
metres(.86);
metres(.85);
metres(1.2);
metres(1.7);
// ../edsaperia/castle/src/castle/wallEnds.ts
/** Whether a pier stands where walls leave a corner in these ways: not where one just runs straight on. */
var hasPier = (ways) => ways.length > 0 && !(ways.length === 2 && Math.abs(Math.abs(ways[0] - ways[1]) - 180) < 2);
function wallsAt(storeys, floor) {
	const walls = /* @__PURE__ */ new Map();
	const add = (p, q) => {
		const key = pointKey(p);
		if (!walls.has(key)) walls.set(key, /* @__PURE__ */ new Set());
		walls.get(key).add((Math.round(Exact.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI) + 360) % 360);
	};
	for (const { id, sides } of storeys.cells.values()) for (const side of sides) {
		if (storeys.standing(floor, id, side).kind !== "wall") continue;
		add(side.from, side.to);
		add(side.to, side.from);
	}
	return walls;
}
// ../edsaperia/castle/src/castle/workRooms.ts
/** Of floor inside the middles of the walls, in square units (4 m²): enough for a hearth and a table, and for a row of stalls. */
var SMALLEST = {
	kitchen: 4.5,
	stable: 5.5
};
/** Larger than this and a kitchen is a hall. */
var LARGEST = 22;
/** A store room is no larger, and there are so many of them. */
var STORES = {
	largest: 13,
	most: 2,
	reach: 16
};
/** How much further off a room may be, to have a door to the hall, a way out to a court, or only a court beside it; and to be off every route. */
var WORTH = {
	hall: 4,
	way: 5,
	court: 4,
	quiet: 8
};
/** What a room is chosen for has to fit, before its doors and lamps are there. So many rooms are tried. */
var FIRST = {
	kitchen: "Kitchen hearth",
	stable: "Stalls"
};
var TRIED = 6;
/** A wall that a hearth or a pair of stalls can stand against. */
var LONG = 1.5;
function chooseWorkRooms({ storeys, hasWindow }) {
	const { plan } = storeys;
	const chosen = /* @__PURE__ */ new Map();
	const onRoute = new Set(walksOf(plan).flatMap((route) => route.map(({ floor, cell }) => `${floor} ${cell}`)));
	const middleOf = ({ cells }) => {
		const all = cells.map((id) => storeys.cells.get(id).centre);
		return [0, 1].map((k) => all.reduce((sum, at) => sum + at[k], 0) / all.length);
	};
	const isCourt = (floor, cell) => {
		const there = storeys.at(floor, cell);
		return isRoom(there) && !isIndoors(there);
	};
	/** What tells whether a room suits. */
	const measured = plan.rooms.filter((room) => storeys.dropOf(room) === 0 || room.purpose !== void 0).filter(({ kind, openToSky, purpose }) => kind === "chamber" && !openToSky && purpose !== "strongroom" || purpose === "kitchen" || purpose === "stables" || purpose === "store room").map((room) => {
		let [area, isByCourt] = [0, false];
		const walls = [];
		for (const id of room.cells) storeys.cells.get(id).sides.forEach((side, i) => {
			area += (side.from[0] * side.to[1] - side.to[0] * side.from[1]) / 2;
			const stand = storeys.standing(room.floor, id, side);
			if (stand.kind !== "wall") return;
			isByCourt ||= isCourt(room.floor, side.beyond);
			if (!stand.opening && side.length > LONG && !hasWindow(room.floor, id, i)) walls.push({
				name: `${id} ${i}`,
				side
			});
		});
		const beyond = plan.openings.filter(({ floor, kind, between }) => floor === room.floor && kind !== "open" && between.filter((cell) => room.cells.includes(cell)).length === 1).map(({ between }) => between.find((cell) => !room.cells.includes(cell)));
		return {
			room,
			area,
			walls,
			isByCourt,
			at: middleOf(room),
			hasWayOut: beyond.some((cell) => isCourt(room.floor, cell)),
			isByHall: beyond.some((cell) => {
				const there = storeys.at(room.floor, cell);
				return isRoom(there) && there.kind === "greatHall";
			}),
			isQuiet: !room.cells.some((cell) => onRoute.has(`${room.floor} ${cell}`))
		};
	});
	function fits({ room, walls }, kind) {
		const floor = new RoomFloor({
			storeys,
			room,
			hasWindow,
			lamps: [],
			leaves: []
		});
		return sizesOf(kind, "").some((size) => walls.some((wall) => floor.against(wall, size, false)));
	}
	function choose(use, suits, by) {
		const asked = measured.find(({ room: { id, purpose } }) => purpose !== void 0 && !chosen.has(id) && use !== "store room" && purpose === (use === "stable" ? "stables" : use));
		if (asked) {
			chosen.set(asked.room.id, {
				use,
				isByCourt: asked.isByCourt
			});
			return asked;
		}
		const first = FIRST[use];
		const found = measured.filter((one) => !chosen.has(one.room.id) && !one.room.purpose && suits(one)).map((one) => ({
			one,
			far: by(one) - (one.isQuiet ? WORTH.quiet : 0)
		})).sort((a, b) => a.far - b.far || (a.one.room.id < b.one.room.id ? -1 : 1)).slice(0, TRIED).find(({ one }) => !first || fits(one, first));
		if (found) chosen.set(found.one.room.id, {
			use,
			isByCourt: found.one.isByCourt
		});
		return found?.one;
	}
	const own = plan.rooms.filter(({ kind }) => kind === "greatHall");
	const halls = (own.length ? own : plan.rooms.filter(({ purpose }) => purpose === "great hall")).map((hall) => ({
		floor: hall.floor,
		at: middleOf(hall)
	}));
	const toHall = ({ room, at }) => Math.min(1e400, ...halls.filter(({ floor }) => floor === room.floor).map((hall) => distance(hall.at, at)));
	const kitchen = choose("kitchen", (one) => one.area > SMALLEST.kitchen && one.area < LARGEST && one.walls.length >= 2 && toHall(one) < 1e400, (one) => toHall(one) - (one.isByHall ? WORTH.hall : 0) - (one.hasWayOut ? WORTH.way : one.isByCourt ? WORTH.court : 0));
	const { edge: [p, q] } = plan.gate;
	const gate = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
	choose("stable", ({ room, area, walls, hasWayOut }) => room.floor === 1 && hasWayOut && area > SMALLEST.stable && walls.length >= 2, ({ at }) => distance(at, gate));
	for (const { room, isByCourt } of measured) if (room.purpose === "store room") chosen.set(room.id, {
		use: "store room",
		isByCourt
	});
	for (let k = 0; kitchen && k < STORES.most; k++) choose("store room", ({ room, area, at }) => !isWayThrough(room) && room.floor === kitchen.room.floor && area < STORES.largest && distance(at, kitchen.at) < STORES.reach, ({ area, at }) => distance(at, kitchen.at) + area);
	return chosen;
}
// ../edsaperia/castle/src/castle/slabs.ts
/** A stone, with half a joint on every side; and that half, as a share of it: a joint is 3.5 cm wide. */
var SLAB = metres(2 / 3);
var HALF = metres(.0175) / SLAB;
var DIAGONAL = Math.SQRT1_2;
-DIAGONAL;
var slabAt = ([x, y]) => [Math.floor((x + y) * DIAGONAL / SLAB), Math.floor((y - x) * DIAGONAL / SLAB)];
/** A stone's corners between its joints, as shares of its square. */
var CORNERS = [
	[HALF, HALF],
	[1 - HALF, HALF],
	[1 - HALF, 1 - HALF],
	[HALF, 1 - HALF]
];
/** What is left of a convex face on the left of a line from one place to another. */
function leftOf(face, [ax, ay], [bx, by]) {
	const side = ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
	const sides = face.map(side);
	if (sides.every((one) => one >= -1e-9)) return face;
	return face.flatMap((p, i) => {
		const q = face[(i + 1) % face.length];
		const [s, t] = [sides[i], sides[(i + 1) % face.length]];
		const cut = s < -1e-9 && t > 1e-9 || s > 1e-9 && t < -1e-9 ? [[p[0] + (q[0] - p[0]) * s / (s - t), p[1] + (q[1] - p[1]) * s / (s - t)]] : [];
		return s >= -1e-9 ? [p, ...cut] : cut;
	});
}
var areaOf = (face) => face.reduce((sum, [x, y], i) => {
	const [u, v] = face[(i + 1) % face.length];
	return sum + (x * v - u * y) / 2;
}, 0);
/** The outline as convex pieces: itself, or where it turns inwards the triangles from its middle to each of its sides. */
function convex(centre, outline) {
	return outline.every(([x, y], i) => {
		const [[a, b], [c, d]] = [outline[(i + 1) % outline.length], outline[(i + 2) % outline.length]];
		return (a - x) * (d - b) - (b - y) * (c - a) >= -1e-9;
	}) ? [outline] : outline.map((p, i) => [
		centre,
		p,
		outline[(i + 1) % outline.length]
	]);
}
/** The faces of the stones over an outline that can all be seen from `centre`, anticlockwise: each stone's own, cut where the outline ends. */
function slabsOver(centre, outline) {
	const at = outline.map(slabAt);
	const [columns, rows] = [at.map(([column]) => column), at.map(([, row]) => row)];
	const pieces = convex(centre, outline);
	const found = [];
	for (let column = Math.min(...columns); column <= Math.max(...columns); column++) for (let row = Math.min(...rows); row <= Math.max(...rows); row++) {
		const whole = CORNERS.map(([a, b]) => {
			const [p, q] = [(column + a) * SLAB, (row + b) * SLAB];
			return [(p - q) * DIAGONAL, (p + q) * DIAGONAL];
		});
		const faces = pieces.map((piece) => piece.reduce((left, p, i) => left.length ? leftOf(left, p, piece[(i + 1) % piece.length]) : left, whole)).filter((face) => face.length > 2 && areaOf(face) > 1e-6);
		if (faces.length > 1 && faces.reduce((sum, face) => sum + areaOf(face), 0) > areaOf(whole) - 1e-6) found.push({
			column,
			row,
			face: whole
		});
		else for (const face of faces) found.push({
			column,
			row,
			face
		});
	}
	return found;
}
/**
* Under them, whole from wall to wall, lies what shows in their joints: so near under that what stands on them stands level,
* that nobody sees under a wall along a joint, and that no foot finds a crack; and far enough that it never shows through
* them, down a long room or corridor, for want of a difference in depth.
*/
var BED = metres(.003);
/** Lays them in a cell, their tops at `height`. */
function laySlabs(maker, centre, outline, height) {
	maker.level("Wrought iron", centre, outline, height - BED);
	for (const { column, row, face } of slabsOver(centre, outline)) {
		const [u, v] = [hash01(column * 131 + row, 7) * 9, hash01(column * 131 + row, 8) * 9];
		maker.picture("Carved stone", face.map(([x, y]) => [
			x,
			y,
			height
		]), (i) => [(face[i][0] + face[i][1]) * DIAGONAL + u, (face[i][1] - face[i][0]) * DIAGONAL + v]);
	}
}
// ../edsaperia/castle/src/castle/dressCastle.ts
/** They are small, for the castle hides them one by one: a patch costs no draw of its own (`stoneView.ts`). */
var PATCH = 3.6;
/** The open sky straight over a light well gives this much more than what a window looks out on. */
var DOWN_A_WELL = 1.5;
/** The foot of a sunken hall's windows, which are high over its own floor. */
var JUST_OVER_GROUND = .3;
/** The open window that a heist's climber comes in by, or Fox goes along a ledge from, over its room's floor. */
var CLIMBED_TO = {
	sill: .5,
	top: 1.6
};
var SLIT = {
	width: .1,
	springing: 1.3,
	top: 1.4,
	sill: .7
};
/** The shares of towers that have lost their spires, and of wall-tops that are broken. */
var BROKEN_TOWERS = .13;
var BROKEN_WALLS = .07;
/** A plan dressed already, by the plan itself and by the features that dressed it: planning a heist's castle may dress it to see its machines (createCastle.ts). */
var dressedAlready = /* @__PURE__ */ new WeakMap();
function dressCastle(plan) {
	const had = dressedAlready.get(plan);
	if (had && had.by.length === FEATURES.length && had.by.every((one, i) => one === FEATURES[i])) return had.dressed;
	const dressed = new Dresser(plan).dress();
	dressedAlready.set(plan, {
		by: [...FEATURES],
		dressed
	});
	return dressed;
}
/** How many walls a room needs without windows, by what a heist's plan asked for it to be. */
var KEPT_WALLS = {
	"portrait gallery": 6,
	library: 5,
	"guard room": 4,
	stables: 3,
	study: 4,
	kitchen: 3,
	"best bedchamber": 3
};
var Dresser = class {
	whole;
	storeys;
	/** The storeys, before anything is made in them. */
	get planned() {
		return this.storeys;
	}
	chance;
	roofs;
	rooms = /* @__PURE__ */ new Map();
	patches = /* @__PURE__ */ new Map();
	blind;
	windows = [];
	onWalls = [];
	standing = [];
	/** The walls that walkways run along, where nothing else may be. */
	along;
	/** The part of each window in one storey, by `floor cell side`, for the wall's two halves. */
	windowHoles = /* @__PURE__ */ new Map();
	peeps = [];
	/** The holes of the peeps, by `floor cell side`, on both of their sides. */
	peepHoles = /* @__PURE__ */ new Map();
	niches = [];
	nicheHoles = /* @__PURE__ */ new Map();
	glass = /* @__PURE__ */ new Map();
	plan;
	climbTo;
	/** It has no window to climb to, and would have one but for the piers of a bridge. */
	isClimbBehindPiers;
	ledges;
	ropeway;
	drawnBridges;
	/** Where its clock tells the hour outside, if it has one. */
	clockFace;
	/** The vaults and corbels under what is carried over open space, by `floor cell` of the storey they are in. */
	undersides = /* @__PURE__ */ new Map();
	/** The light wells, by the cell they are in. */
	wells;
	/** What the features add to, and read. */
	castle;
	constructor(whole) {
		this.whole = whole;
		const plan = this.plan = withOpenWells(whole);
		this.chance = chanceOf(plan.seed);
		const raised = new Map(plan.rooms.flatMap(({ id, kind, rises = kind === "topRoom" ? 1 : 0 }) => rises ? [[id, rises]] : []));
		const towers = raiseTowers(new Storeys(plan, raised), plan, this.chance);
		const bare = new Storeys(plan, raised, towers);
		this.along = alongWalkways(plan);
		this.blind = new Map([...chooseBlindWays({
			storeys: bare,
			chance: this.chance
		})].filter(([, { floor, cell, side }]) => !this.along.isAlong(bare, floor, cell, side)));
		const railed = railedWalls(bare, this.chance, (floor, cell, side) => this.isBlind(bare, floor, cell, side) || this.along.isBehind(bare, floor, cell, side));
		const railedCourts = new Set(railed.map(({ between }) => bare.at(1, between[1])));
		const isUnderWideVault = (floor, cell) => {
			const room = bare.at(floor, cell);
			return isRoom(room) && isWideHall(plan, room) && floor === room.floor + room.floorsHigh - 1;
		};
		const isSunken = (floor, cell) => floor === 1 && cell !== void 0 && bare.sunken.has(cell);
		const crawls = crawlsOf(bare).walls;
		const isCrawled = (floor, cell, side) => {
			const { from, to } = bare.cells.get(cell).sides[side];
			return crawls.has(`${floor} ${wallKey$1(from, to)}`);
		};
		const isTaken = (floor, cell, side) => isCrawled(floor, cell, side) || isSunken(floor, cell) || isSunken(floor, bare.cells.get(cell).sides[side].beyond) || this.along.isBehind(bare, floor, cell, side) || this.isBlind(bare, floor, cell, side) || isUnderWideVault(floor, cell) || isUnderWideVault(floor, bare.cells.get(cell).sides[side].beyond) || railedCourts.has(bare.at(floor, bare.cells.get(cell).sides[side].beyond));
		this.storeys = new Storeys(plan, raised, towers, [
			...railed,
			...cloisterArches(bare),
			...dungeonGrilles(plan),
			...chooseGrilles(bare, this.chance, isTaken)
		]);
		this.wells = new Map(wellsOf(this.storeys).map((shape) => [shape.well.cell, shape]));
		this.roofs = layOutRoofs(this.storeys, (cell) => cell !== plan.crown.cell && this.chance(`broken tower ${cell}`) < BROKEN_TOWERS);
		for (const { vaults } of FEATURES) for (const { floor, cells, facets } of vaults?.({
			plan: whole,
			storeys: this.storeys
		}) ?? []) for (const id of cells) this.undersides.set(`${floor} ${id}`, facets);
		this.chapel = chapelRooms(this.plan, this.storeys).candidates[0]?.id;
		const isFree = (room, cell, i) => {
			const side = cell.sides[i];
			return !this.isBlind(this.storeys, room.floor, cell.id, i) && !this.hasWay(room.floor, cell.id, side) && !this.along.isAlong(this.storeys, room.floor, cell.id, i) && !this.along.isBehindStair(room.floor, side) && this.coveredTo(room.floor, side, cell.id) === 0;
		};
		this.climbTo = chooseClimbWindow(this.storeys, this.roofs, isFree);
		this.drawnBridges = chooseDrawnBridges(this.storeys, (floor, cell) => this.undersides.has(`${floor} ${cell}`));
		this.isClimbBehindPiers = !this.climbTo && chooseClimbWindow(this.storeys, this.roofs, isFree, false) !== void 0;
		this.ledges = chooseLedges(this.storeys, CLIMBED_TO.sill, this.climbTo, (room, cell, i) => isFree(room, this.storeys.cells.get(cell), i));
		this.ropeway = chooseRopeway(this.storeys, CLIMBED_TO.sill, this.climbTo, this.ledges, (room, cell, i) => isFree(room, this.storeys.cells.get(cell), i));
		if (this.ropeway) for (const own of /* @__PURE__ */ new Set([whole, this.storeys.plan])) addRopeway(own, this.ropeway);
		for (const { floor, near, far, cells } of this.drawnBridges) {
			const [wx, wy] = [far[0] - near[0], far[1] - near[1]].map((d) => d / Math.hypot(far[0] - near[0], far[1] - near[1]));
			const beyond = ([x, y], way) => [.5, 1.6].flatMap((on) => this.storeys.cellAt(x + wx * on * way, y + wy * on * way) ?? []);
			walkToo(this.storeys.plan, [
				...beyond(near, -1).reverse(),
				...cells,
				...beyond(far, 1)
			].map((cell) => ({
				floor,
				cell
			})));
		}
		for (const { floor, ends } of [...this.ledges, ...this.ropeway ? [this.ropeway] : []]) for (const { cell, side } of ends) walkToo(this.storeys.plan, [{
			floor,
			cell: this.storeys.cells.get(cell).sides[side].beyond ?? cell
		}, {
			floor,
			cell
		}]);
		for (const place of machinesStandOn(this.storeys)) walkToo(this.storeys.plan, place);
		if (this.climbTo) for (const way of plan.climbingTower ? roundStops(this.storeys, this.climbTo.way) : [[...this.climbTo.way]]) walkToo(this.storeys.plan, way);
		this.clockFace = chooseClockFace(this.storeys, this.climbTo);
		this.chooseWindows();
		this.choosePeeps();
		this.castle = this.building();
		if (this.climbTo) {
			const { from, to, ...own } = this.climbTo.wall;
			this.onWalls.push({
				from: to,
				to: from,
				...own
			});
		}
		if (this.ropeway) this.onWalls.push(...wallsBy(this.ropeway));
	}
	dress() {
		const { storeys } = this;
		let wallsBefore = /* @__PURE__ */ new Map();
		for (let floor = storeys.lowest; floor <= storeys.highest + 1; floor++) {
			const walls = wallsAt(this.storeys, floor);
			this.wallsBelow = wallsBefore;
			wallsBefore = walls;
			for (const cell of storeys.cells.values()) if (storeys.at(floor, cell.id) !== "solid") this.dressCell(floor, cell, walls);
		}
		for (const { name, make } of FEATURES) {
			const made = make?.(this.castle);
			if (made !== void 0) Object.assign(this.made, { [name]: made });
		}
		const rooms = new Map([...this.rooms].map(([id, maker]) => [id, maker.finish()]));
		for (const { id, kind, floor } of storeys.plan.rooms) if (floor === 0 && kind !== "straightStair") for (const { positions } of rooms.get(id) ?? []) for (let i = 1; i < positions.length; i += 3) positions[i] = Math.min(positions[i], -OVER_ROOM);
		const roomNumbers = new Map([...rooms.keys()].map((id, i) => [id, i + 1]));
		const outside = [...this.patches.values()].map((maker) => placed(maker.finish()));
		const props = propsOf(this.made).map(({ name, props: own }) => ({
			name,
			...litProps(own)
		}));
		shadeOutside([
			...outside,
			...props.map(({ open }) => open),
			...FEATURES.map((one) => one.meshes?.(madeBy(this.made, one)) ?? [])
		], storeys);
		const within = [rooms, ...props.map(({ lit }) => lit)];
		bakeLight(new Map(within.flatMap((all) => [...all.keys()]).map((id) => [id, within.flatMap((all) => all.get(id) ?? [])])), (room) => roomNumbers.get(room), this.daylight(), this.waysBetweenRooms(), lightsOf(this.made), new Map(inTheDark(this.made.sleepers.asleep).map(({ room }) => [room, ASLEEP.dark])));
		const { windows, peeps, niches, roofs, workRooms, wideCeilings, standing, onWalls, climbTo, ledges, ropeway, drawnBridges, clockFace } = this.castle;
		return {
			...this.made,
			windows,
			peeps,
			niches,
			roofs,
			workRooms,
			wideCeilings,
			standing,
			onWalls,
			climbTo,
			ledges,
			ropeway,
			drawnBridges,
			clockFace,
			plan: this.whole,
			storeys,
			rooms,
			roomNumbers,
			outside,
			blind: this.blind,
			glass: [...this.glass.values()].map(({ tile }) => tile),
			heads: this.heads,
			propLight: Object.fromEntries(props.map(({ name, light }) => [name, light()]))
		};
	}
	/** What the features have made so far, by name. */
	made = {};
	building() {
		const { storeys, plan } = this;
		const ceilingOver = (room, floor, cell) => {
			const over = this.vaultOver(room, floor, cell);
			return over && heightOver(over, storeys.cells.get(cell).centre) - .02;
		};
		const hasWindow = (floor, cell, side) => this.windowHoles.has(`${floor} ${cell} ${side}`) || this.peepHoles.has(`${floor} ${cell} ${side}`) || this.nicheHoles.has(`${floor} ${cell} ${side}`) || this.blind.has(blindKey(floor, cell, side)) || this.isUnderLowVault(floor, cell, side) || this.along.isAlong(storeys, floor, cell, side) || isBySpit(storeys, floor, cell, side) || isByMill(storeys, floor, cell, side);
		return {
			plan: this.whole,
			storeys,
			chance: this.chance,
			made: this.made,
			ceilingOver,
			hasWindow,
			workRooms: chooseWorkRooms({
				storeys,
				hasWindow
			}),
			hasVault: (room) => this.hasVault(room),
			undersideAt: (floor, cell) => this.undersides.get(`${floor} ${cell}`),
			outsideAt: (at) => this.outsideMaker(at),
			inRoom: (room) => this.roomMaker(room),
			addOutside: (name, maker) => {
				this.patches.set(name, maker);
			},
			takeWall: (stretch) => {
				this.onWalls.push(stretch);
			},
			standOnGround: (at) => {
				this.standing.push(at);
			},
			windows: this.windows,
			peeps: this.peeps,
			niches: this.niches,
			roofs: this.roofs,
			blind: this.blind,
			climbTo: this.climbTo,
			ledges: this.ledges,
			ropeway: this.ropeway,
			drawnBridges: this.drawnBridges,
			clockFace: this.clockFace,
			standing: this.standing,
			onWalls: this.onWalls,
			wideCeilings: new Map(plan.rooms.filter((room) => isWideHall(plan, room)).flatMap((room) => room.cells.map((id) => [`${room.id} ${id}`, ceilingOver(room, room.floor + room.floorsHigh - 1, id) - .04])))
		};
	}
	roomMaker(id) {
		if (!this.rooms.has(id)) this.rooms.set(id, new MeshMaker());
		return this.rooms.get(id);
	}
	outsideMaker([x, y]) {
		const key = `${Math.floor(x / PATCH + .5)},${Math.floor(y / PATCH + .5)}`;
		if (!this.patches.has(key)) this.patches.set(key, new MeshMaker());
		return this.patches.get(key);
	}
	hasVault(room) {
		if (room.purpose === "best bedchamber" || room.rises || isMillRoom(this.storeys, room.id) || room.purpose === "kitchen" && hasSpit(this.storeys)) return false;
		return room.kind !== "chamber" || this.chance(`ceiling ${room.id}`) < .4;
	}
	floorOf(room) {
		return floorOf(room, this.castle.workRooms, this.chance, this.plan);
	}
	/**
	* How high over its floor a storey's wall is covered by a roof standing against its outside: 0 where it is clear, and
	* Infinity where the other side is not open air or a walk at all.
	*/
	coveredTo(floor, { beyond, from: p, to: q }, from) {
		if (beyond === void 0 || isBuilt(this.storeys.at(floor, beyond))) return 1e400;
		if (!this.storeys.isInside(beyond) && wallCoveredTo(this.plan, p, q) > (floor - 1) * FLOOR$3 + .5) return 1e400;
		const roof = this.roofs.get(`${floor} ${beyond}`);
		if (!roof) return 0;
		if (roof.kind !== "pitched") return 1e400;
		const sides = this.storeys.cells.get(beyond).sides;
		return Math.max(0, ...sides.map((side, i) => side.beyond === from ? Math.max(roof.rim[i], roof.rim[(i + 1) % sides.length]) : 0));
	}
	/**
	* The glass for a window, in one of its versions: the castle's richest design in its halls and top room, its middle one
	* in chambers and gate halls, and its plainest in passages and stairs (`designsFor`). The room first in line to be the
	* chapel has the chapel's own.
	*/
	glassOf(room, name, width, height) {
		const { glass: richest = 0 } = livingOf(this.plan.recipe.means);
		const tile = glassFor(width, height, room.id === this.chapel ? 3 : Math.max(richest, Math.min(2, GLASS_TIER[room.kind] ?? 2)), Math.floor(this.chance(`glass ${name}`) * 2));
		const key = tileKey(tile);
		if (!this.glass.has(key)) {
			if (this.glass.size >= MOST_TILES) return 0;
			this.glass.set(key, {
				index: this.glass.size,
				tile
			});
		}
		return this.glass.get(key).index;
	}
	/** The widest walls of a room that a heist's plan asked for, which its shelves, racks or pictures are to stand or hang against: they have no window. */
	wallsToKeep({ id: room, purpose, cells, floor }) {
		const { storeys } = this;
		const wayIn = (this.plan.critical?.stops ?? []).flatMap((stop) => stop.given && stop.room === room && stop.entry ? [stop.entry] : [])[0];
		const most = purpose ? KEPT_WALLS[purpose] ?? 2 : 0;
		if (most === 0) return /* @__PURE__ */ new Set();
		const kept = squaresToClear(storeys.plan).get(room);
		const clear = kept && new Set(kept);
		const plain = cells.flatMap((id) => storeys.cells.get(id).sides.flatMap((side, i) => {
			const stand = storeys.standing(floor, id, side);
			return stand.kind === "wall" && !stand.opening && side.length >= .99 && !(wayIn?.cell === id && wayIn.beyond === side.beyond) && !this.isBlind(storeys, floor, id, i) ? [{
				name: `${id} ${i}`,
				length: side.length,
				isFurnished: clear !== void 0 && !clear.has(id)
			}] : [];
		}));
		return new Set(plain.sort((a, b) => Number(b.isFurnished) - Number(a.isFurnished) || b.length - a.length || (a.name < b.name ? -1 : 1)).slice(0, most).map(({ name }) => name));
	}
	chooseWindows() {
		const { storeys, plan } = this;
		const entries = new Map((plan.critical?.stops ?? []).flatMap((stop) => stop.given && stop.entry ? [[stop.room, stop.entry]] : []));
		const hearth = hearthWall(plan);
		const lit = new Set(plan.recipe.roomSizes === "grand" ? (plan.critical?.ways ?? []).flatMap((way) => way.given ? way.rooms : []) : []);
		for (const room of plan.rooms) {
			if (room.openToSky || room.kind === "cloister" || room.purpose === "strongroom") continue;
			const share = room.kind === "topRoom" ? 1 : room.kind === "corridor" ? lit.has(room.id) ? 1 : .55 : room.kind === "stairTower" || room.kind === "straightStair" ? .35 : .9;
			const isStair = room.kind === "stairTower" || room.kind === "straightStair";
			const isSpiral = room.kind === "stairTower";
			const kept = new Set(this.wallsToKeep(room));
			if (hearth?.wall && hearth.rooms.includes(room.id)) storeys.cells.get(hearth.wall.cell).sides.forEach(({ beyond }, i) => {
				if (beyond === hearth.wall.beyond) kept.add(`${hearth.wall.cell} ${i}`);
			});
			const wayIn = entries.get(room.id);
			const isWell = room.kind === "stairwell";
			const isSunken = storeys.dropOf(room) > 0;
			const steps = new Set(isWell ? plan.stairs.flatMap(({ bottom, over }) => (over ?? []).map((cell) => `${bottom.floor} ${cell}`)) : []);
			for (const id of room.cells) {
				const top = storeys.topFloorOf(room, id);
				storeys.cells.get(id).sides.forEach((side, i) => {
					const isOpen = this.climbTo?.room === room.id && this.climbTo.cell === id && this.climbTo.side === i ? "climb" : [...this.ledges, ...this.ropeway ? [this.ropeway] : []].some(({ ends }) => ends.some((end) => end.room === room.id && end.cell === id && end.side === i)) ? "ledge" : void 0;
					if (side.length < .99 || [0, 1].some((up) => isBySpit(storeys, room.floor + up, id, i)) || !isOpen && (kept.has(`${id} ${i}`) || this.isBlind(storeys, room.floor, id, i) || !isSpiral && !(wayIn?.cell === id && wayIn.beyond === side.beyond) && this.chance(`window ${room.id} ${id} ${i}`) > share)) return;
					const covered = (floor) => this.climbTo && isUnderIt(storeys, this.climbTo, floor, side) || this.clockFace && isBehindFace(this.clockFace, floor, id, i) || isAtLiftHead(storeys.plan, floor, id) || steps.has(`${floor} ${id}`) || this.hasWay(floor, id, side) || this.along.isBehindStair(floor, side) ? 1e400 : this.coveredTo(floor, side, id);
					const wide = side.length > 1.5 && !isStair;
					const width = isStair ? .26 : wide ? .84 : .5;
					const add = (floor, count, foot, highest) => {
						const last = floor + count - 1;
						const { at } = frameOf$1(side.from, side.to, 0);
						const over = this.vaultOver(room, last, id);
						const point = !over ? highest : Math.min(highest, ...[
							-1,
							0,
							1
						].map((k) => {
							const [x, y] = at(side.length / 2 + k * width / 2, HALF_WALL, 0);
							return heightOver(over, [x, y]) - (last - 1) * FLOOR$3 - .12 + (k === 0 ? 0 : width * .6);
						}));
						if (point < (count > 1 ? 0 : foot) + width + .1) return;
						const [low, high] = [(floor - 1) * FLOOR$3 + foot, (floor + count - 2) * FLOOR$3 + point];
						const window = {
							room: room.id,
							cell: id,
							side: i,
							floor,
							storeys: count,
							width,
							foot: low,
							top: high,
							tile: this.glassOf(room, `${id} ${i} ${floor}`, width, high - low),
							...isOpen && { isOpen },
							...isSpiral && !isOpen && { isClear: true }
						};
						this.windows.push(window);
						const springing = point - width * Math.sqrt(3) / 2;
						(count === 1 ? [{
							width,
							springing,
							top: point,
							sill: foot
						}] : [{
							width,
							springing: FLOOR$3,
							top: FLOOR$3,
							sill: foot,
							opensAbove: true
						}, {
							width,
							springing,
							top: point,
							sill: 0,
							opensBelow: true
						}]).forEach((hole, k) => this.windowHoles.set(`${floor + k} ${id} ${i}`, {
							hole,
							window
						}));
					};
					if (isOpen) {
						add(room.floor, 1, CLIMBED_TO.sill, CLIMBED_TO.top);
						return;
					}
					for (let floor = room.floor; floor <= top; floor++) {
						const low = covered(floor) > 0 ? covered(floor) + .12 : 0;
						if (low > .95) continue;
						if (!isStair && !isWell && floor < top && covered(floor + 1) === 0 && !this.along.isAlong(storeys, floor + 1, id, i)) {
							add(floor, 2, isSunken ? JUST_OVER_GROUND : 1, 1.62);
							floor++;
						} else if (isSpiral) {
							if (this.chance(`window ${room.id} ${id} ${i} ${floor}`) > SPIRAL_WINDOWS.share) continue;
							const step = stepBefore(plan, storeys.cells.get(id), floor, side);
							const foot = Math.min(SPIRAL_WINDOWS.highestFoot, Math.max(low, SPIRAL_WINDOWS.lowestFoot, (step ?? .45) + SPIRAL_WINDOWS.over));
							add(floor, 1, foot, Math.min(SPIRAL_WINDOWS.top, foot + SPIRAL_WINDOWS.tall));
						} else if (isStair) add(floor, 1, .95, 1.6);
						else add(floor, 1, Math.max(low, floor > room.floor ? .25 : isSunken ? JUST_OVER_GROUND : .55), 1.6);
					}
				});
			}
		}
	}
	/**
	* Something on every wall of each turn of a spiral stair but its landing's (#213): where there is no window, an opening
	* down into the room beside it, so that one sees where one has been and is going, or else a niche; over the step before
	* the wall. Which is chosen for each turn, as its windows are, so that no turn is like the last.
	*/
	choosePeeps() {
		const { storeys, plan } = this;
		const chosen = [];
		for (const { kind, room, bottom: { floor: from, cell: id } } of plan.stairs) {
			if (kind !== "spiral") continue;
			const cell = storeys.cells.get(id);
			const walls = [];
			const round = cell.sides.map((side, i) => ({
				side,
				i,
				step: stepBefore(plan, cell, from, side)
			})).filter(({ step }) => step !== void 0).sort((a, b) => a.step - b.step);
			for (const { side, i, step: before } of round) {
				const step = before;
				if (side.beyond === void 0) continue;
				const isUpper = step + NICHES.over + NICHES.tall > FLOOR$3 - NICHES.under;
				const floor = isUpper ? from + 1 : from;
				const over = isUpper ? step - FLOOR$3 : step;
				const own = storeys.at(floor, id);
				if (!isRoom(own) || own.id !== room) continue;
				const stand = storeys.standing(floor, id, side);
				if (stand.kind !== "wall" || stand.opening || this.blind.has(blindKey(floor, id, i))) continue;
				if (this.windowHoles.has(`${floor} ${id} ${i}`)) {
					walls.push({
						side: i,
						floor,
						over,
						window: true,
						isPeep: false
					});
					continue;
				}
				const niche = this.nicheAt(room, cell, floor, i, over, `${room} ${from}`);
				const there = storeys.at(floor, side.beyond);
				const peep = isIndoors(there) && there.kind !== "stairTower" && there.kind !== "straightStair" && there.kind !== "stairwell" && storeys.dropOf(there) === 0 ? this.peepAt(room, cell, floor, i, over, there.id) : void 0;
				if (!niche && !peep) continue;
				walls.push({
					side: i,
					floor,
					over,
					window: false,
					...peep && { peep },
					...niche && { niche },
					isPeep: false
				});
			}
			const { centre } = cell;
			const angleOf = ([x, y]) => Exact.atan2(y - centre[1], x - centre[0]);
			const steps = spiralSteps(cell.cell.outline, centre, landingOf(plan, from, cell)).steps.map(({ outline: [, middle] }) => angleOf(middle));
			const sense = Math.sign(Exact.sin(steps[1] - steps[0])) || 1;
			/** How far round the turn an angle is from its first step, the way it climbs. */
			const roundOf = (angle) => ((angle - steps[0]) * sense % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
			const at = new Map(walls.map((wall) => [wall, roundOf(angleOf(middleOf(cell.sides[wall.side])))]));
			const last = roundOf(steps.at(-1));
			/** The walls kept, as `choice` has it: each of its bits, from the lowest, a choice of the nearer wall where it can be. */
			const choose = (choice) => {
				const kept = new Set(walls.filter(({ window }) => window));
				let [open, bit] = [0, 0];
				const seenTo = (wall) => at.get(wall) + SEEN.behind;
				while (open <= last) {
					const seeing = walls.filter((wall) => at.get(wall) - SEEN.ahead <= open && seenTo(wall) > open).sort((a, b) => at.get(b) - at.get(a));
					const next = seeing.find((wall) => kept.has(wall)) ?? (seeing.length > 1 && choice >> bit++ & 1 ? seeing[1] : seeing[0]);
					if (!next) {
						const ahead = steps.map(roundOf).filter((one) => one > open).sort((a, b) => a - b)[0];
						if (ahead === void 0) break;
						open = ahead;
						continue;
					}
					kept.add(next);
					open = seenTo(next);
				}
				let lastPeep = false;
				for (const wall of walls) {
					wall.isPeep = false;
					if (!kept.has(wall) || wall.window) continue;
					wall.isPeep = wall.peep !== void 0 && (!wall.niche || !lastPeep);
					lastPeep = wall.isPeep;
				}
				if (![...kept].some(({ window, isPeep }) => !window && !isPeep)) {
					const into = [...kept].find(({ window, niche }) => !window && niche) ?? walls.find((wall) => !kept.has(wall) && wall.niche);
					if (into) {
						into.isPeep = false;
						kept.add(into);
					}
				}
				return walls.filter((wall) => kept.has(wall));
			};
			const patternOf = (kept) => round.map(({ i }) => [from, from + 1].map((one) => {
				if (this.windowHoles.has(`${one} ${id} ${i}`)) return "w";
				const wall = kept.find(({ side, floor }) => side === i && floor === one && !this.windowHoles.has(`${floor} ${id} ${side}`));
				return wall ? wall.isPeep ? "o" : "n" : "-";
			}).join("/")).join(" ");
			chosen.push({
				room,
				choose,
				patternOf
			});
		}
		const seen = /* @__PURE__ */ new Set();
		for (const { choose, patternOf } of chosen) {
			let walls = choose(0);
			for (let choice = 0; choice < CHOICES && seen.has(patternOf(walls)); choice++) {
				walls = choose(choice);
				for (const wall of walls) {
					if (!seen.has(patternOf(walls))) break;
					if (wall.window || !wall.peep || !wall.niche) continue;
					wall.isPeep = !wall.isPeep;
					if (seen.has(patternOf(walls)) || !walls.some(({ window, isPeep }) => !window && !isPeep)) wall.isPeep = !wall.isPeep;
				}
			}
			seen.add(patternOf(walls));
			for (const wall of walls) (wall.isPeep ? wall.peep : wall.niche)?.();
		}
	}
	/** What would make an opening over the step before a wall of a spiral stair into the room beside it, if one can be there. */
	peepAt(room, cell, floor, i, over, beyondRoom) {
		const { storeys } = this;
		const side = cell.sides[i];
		const sill = Math.max(PEEPS.lowest, Math.min(over + PEEPS.over, FLOOR$3 - PEEPS.under - PEEPS.tall));
		const point = sill + PEEPS.tall;
		if (sill < over || side.beyond === void 0) return void 0;
		const beyond = side.beyond;
		const back = storeys.cells.get(beyond).sides.findIndex((one) => one.beyond === cell.id && pointKey(one.to) === pointKey(side.from));
		if (back < 0 || this.windowHoles.has(`${floor} ${beyond} ${back}`) || this.blind.has(blindKey(floor, beyond, back))) return void 0;
		return () => {
			const hole = {
				width: PEEPS.width,
				springing: point - PEEPS.width * Math.sqrt(3) / 2,
				top: point,
				sill
			};
			this.peepHoles.set(`${floor} ${cell.id} ${i}`, hole);
			this.peepHoles.set(`${floor} ${beyond} ${back}`, hole);
			const base = (floor - 1) * FLOOR$3;
			this.peeps.push({
				room,
				cell: cell.id,
				side: i,
				floor,
				width: PEEPS.width,
				foot: base + sill,
				top: base + point,
				beyond: {
					room: beyondRoom,
					cell: beyond,
					side: back
				}
			});
		};
	}
	/** What would make a niche over the step before a wall of a spiral stair, if one can be there: `over` is the step's height over this floor. */
	nicheAt(room, cell, floor, i, over, turn) {
		const sill = Math.max(NICHES.lowest, Math.min(over + NICHES.over, FLOOR$3 - NICHES.under - NICHES.tall));
		const point = sill + NICHES.tall;
		if (sill < over) return void 0;
		return () => {
			this.nicheHoles.set(`${floor} ${cell.id} ${i}`, {
				width: NICHES.width,
				springing: point - NICHES.width * Math.sqrt(3) / 2,
				top: point,
				sill
			});
			const base = (floor - 1) * FLOOR$3;
			this.niches.push({
				room,
				turn,
				cell: cell.id,
				side: i,
				floor,
				width: NICHES.width,
				foot: base + sill,
				top: base + point
			});
		};
	}
	dressCell(floor, cell, walls) {
		const { storeys, plan } = this;
		const { id, sides, centre } = cell;
		if (isTimber(this.drawnBridges, floor, id)) return;
		const here = storeys.at(floor, id);
		const indoors = isIndoors(here);
		const roof = this.roofs.get(`${floor} ${id}`);
		const base = (floor - 1) * FLOOR$3;
		const maker = indoors ? this.roomMaker(here.id) : this.outsideMaker(centre);
		const below = storeys.at(floor - 1, id);
		const isOverCloister = isRoom(below) && below.kind === "cloister";
		const stands = sides.map((side, i) => roof ? roof.edges[i] && !isOverCloister ? { kind: "battlements" } : storeys.standing(floor, id, side) : storeys.standing(floor, id, side));
		if (!here && !roof && stands.every(({ kind }) => kind === "clear") && storeys.at(floor + 1, id) === void 0 && !sides.some(({ from }) => walls.has(pointKey(from)))) {
			if (floor === 1) this.pave(cell);
			return;
		}
		const isVaulted = indoors && this.hasVault(here);
		const top = indoors ? storeys.topFloorOf(here, id) : floor;
		const n = sides.length;
		const drop = isRoom(here) && floor === here.floor ? storeys.dropOf(here) : 0;
		sides.forEach((side, i) => {
			const stand = stands[i];
			if (stand.kind === "clear") return;
			const frame = frameOf$1(side.from, side.to, base);
			if (stand.kind !== "wall") {
				if (hasBalustrade(plan, this.chance, here)) return;
				if (roof?.kind === "broken") {
					const heightAt = (at) => .25 + 2.1 * this.chance(`broken corner ${pointKey(at)}`) ** 1.6;
					brokenWall(maker, frame, heightAt(side.from), heightAt(side.to), (k) => this.chance(`broken ${id} ${i} ${k}`), HALF_WALL + .04);
				} else if (roof && stand.kind === "battlements" && this.chance(`broken wall ${id} ${i}`) < BROKEN_WALLS) {
					brokenWall(maker, frame, .5, .4, (k) => this.chance(`broken ${id} ${i} ${k}`));
					growTuft(maker, "grass", frame.at(side.length * .55, .05, .2), .3, this.chance(`tuft ${id} ${i}`));
				} else lowWall(maker, frame, stand.kind);
				return;
			}
			const window = indoors ? this.windowHoles.get(`${floor} ${id} ${i}`) : this.windowFromOutside(floor, id, side);
			const blind = stand.opening ? void 0 : this.blind.get(blindKey(floor, id, i));
			const isSlit = !indoors && !blind && !window && !stand.opening && this.hasSlit(floor, id, i, side);
			const peep = stand.opening ? void 0 : this.peepHoles.get(`${floor} ${id} ${i}`);
			const niche = stand.opening || !indoors ? void 0 : this.nicheHoles.get(`${floor} ${id} ${i}`);
			const hole = stand.opening ? wayThrough(stand.opening, side.length) : blind?.hole ?? window?.hole ?? peep ?? niche ?? (isSlit ? SLIT : void 0);
			if (niche) panel(maker, "Carved stone", frame, (side.length - niche.width) / 2 - .01, (side.length + niche.width) / 2 + .01, NICHE_BACK, niche.sill, niche.top + .01);
			if (blind) this.blindBack(maker, frame, blind);
			if (isSlit) this.takeWall(frame, SLIT.width, base + SLIT.sill, base + SLIT.top);
			if (isSlit) panel(maker, "Wrought iron", frame, (side.length - SLIT.width) / 2 - .01, (side.length + SLIT.width) / 2 + .01, .004, SLIT.sill, SLIT.top);
			const mitre = (k, isWalled) => {
				if (!isWalled) return 0;
				const { from, to } = cornerOf(sides[(k + n - 1) % n].from, sides[k % n].from, sides[k % n].to);
				return 1 / Exact.tan((to - from) / 2);
			};
			const mitres = [mitre(i, stands[(i + n - 1) % n].kind === "wall"), mitre(i + 1, stands[(i + 1) % n].kind === "wall")];
			if (!indoors && stand.opening === "gate" && hole) this.takeWall(frame, hole.width + .4, 0, hole.top + .1);
			const footing = floor > 1 || storeys.isOverChannel(id) && storeys.isOverChannel(side.beyond) && plan.channel.lowest === 1 ? 0 : storeys.isOverRoom(centre) ? -OVER_ROOM : -FOOTING$1;
			const foot = indoors ? -drop : !hole ? footing : 0;
			halfWall(maker, frame, {
				material: "Ashlar wall",
				mitres,
				hole,
				foot,
				bands: indoors ? void 0 : this.lightBands(floor, id, side),
				glass: window && !stand.opening && !window.window.isOpen && !window.window.isClear ? this.glassIn(window.window, side.length, base, indoors) : void 0,
				surround: stand.opening === null || ![
					"arcade",
					"narrowArcade",
					"railing",
					"railingOnBase",
					"cloisterArch"
				].includes(stand.opening)
			});
			if (indoors && stand.opening && hole && (floor > here.floor || drop > 0)) {
				const [near, far] = [(side.length - hole.width) / 2, (side.length + hole.width) / 2];
				const [out, into, sunk] = [
					-.02,
					HALF_WALL + (stand.opening === "grille" ? 0 : .02),
					-.002
				];
				maker.face("Carved stone", [
					frame.at(near, out, sunk),
					frame.at(far, out, sunk),
					frame.at(far, into, sunk),
					frame.at(near, into, sunk)
				]);
			}
			if (!indoors && foot === 0 && footing < 0) panel(maker, "Ashlar wall", frame, 0, side.length, HALF_WALL, footing, 0);
			if (!indoors) {
				const hidden = storeys.isInside(id) ? 0 : wallCoveredTo(this.plan, side.from, side.to, true);
				if (hidden > base) this.takeWall(frame, side.length, base, hidden);
				if (!isBuilt(storeys.at(floor + 1, id))) this.ledge(maker, frame, floor, side, mitres);
				this.plantsOnWall(maker, frame, floor, cell, i, hole !== void 0, stand.opening !== null);
			}
			if (indoors && floor === here.floor && floor < top && here.kind !== "stairTower" && here.kind !== "straightStair" && here.kind !== "stairwell" && !window?.hole.opensAbove && !stand.opening) bar(maker, "Carved stone", frame, [mitres[0] * HALF_WALL, side.length - mitres[1] * HALF_WALL], [HALF_WALL, HALF_WALL + INNER_LEDGE.proud], [FLOOR$3 - INNER_LEDGE.deep, FLOOR$3], { under: true });
		});
		this.piers(maker, cell, floor, stands, walls, {
			indoors,
			isVaulted,
			isTopStorey: floor === top,
			floorsHigh: isRoom(here) ? floor - here.floor + 1 : 1,
			isStair: isRoom(here) && (here.kind === "stairTower" || here.kind === "straightStair"),
			grand: isRoom(here) && hasCompoundPillars(here) ? here : void 0,
			drop
		});
		if (isRoom(here)) this.floorAndCeiling(maker, cell, floor, here, isVaulted, floor === top);
		if (roof) this.buildRoof(maker, cell, roof);
		const above = storeys.at(floor + 1, id);
		const underside = this.undersides.get(`${floor} ${id}`);
		if (underside && !here) buildUnderside(this.castle, cell, floor, underside);
		else if (isRoom(above) && above.floor === floor + 1 && !isBuilt(here) && !isLanding(plan, floor + 1, id) && !isTimber(this.drawnBridges, floor + 1, id)) this.underBridge(maker, cell, floor);
		if (floor === 1 && !here) this.pave(cell);
	}
	/** The dark between the planks of doors that lead nowhere. */
	blindBack(maker, frame, { hole: { width, top } }) {
		const { floor, cell, side, style } = arguments[2];
		const look = arguments[2].look = style.isGrand ? "door" : this.chance(`filled ${floor} ${cell} ${side}`) < .35 ? "stones" : "alcove";
		const [near, far] = [(frame.length - width) / 2 - .01, (frame.length + width) / 2 + .01];
		panel(maker, look === "door" ? "Wrought iron" : look === "stones" ? "Rubble wall" : "Carved stone", frame, near, far, .004, 0, top + .01);
	}
	/** The picture of a window's glass on either half of its wall. Both show each pane in the same place. */
	glassIn({ width, foot, top, tile }, length, base, indoors) {
		return {
			material: indoors ? "Stained glass" : "Stained glass from outside",
			pictureAt: (along, height) => {
				const across = (along - (length - width) / 2) / width;
				return onSheet(tile, indoors ? 1 - across : across, (base + height - foot) / (top - foot));
			}
		};
	}
	/** Whether a wall has a closed way that leads nowhere in it, on either of its faces. */
	isBlind(storeys, floor, id, i) {
		const { from, beyond } = storeys.cells.get(id).sides[i];
		const other = beyond === void 0 ? -1 : storeys.cells.get(beyond).sides.findIndex((side) => side.beyond === id && pointKey(side.to) === pointKey(from));
		return this.blind.has(blindKey(floor, id, i)) || other >= 0 && this.blind.has(blindKey(floor, beyond, other));
	}
	hasWay(floor, id, side) {
		const stand = this.storeys.standing(floor, id, side);
		return stand.kind === "wall" && stand.opening !== null || this.storeys.opening(floor, id, side.beyond) !== void 0;
	}
	windowFromOutside(floor, id, { from, beyond }) {
		if (beyond === void 0) return void 0;
		const i = this.storeys.cells.get(beyond).sides.findIndex((side) => side.beyond === id && pointKey(side.to) === pointKey(from));
		return this.windowHoles.get(`${floor} ${beyond} ${i}`);
	}
	/** Where the light on an outside wall changes fast: at its foot, and under the ledge at its top. */
	lightBands(floor, id, { beyond }) {
		return [...floor === 1 || isBuilt(this.storeys.at(floor - 1, id)) ? [
			0,
			.3,
			.8
		] : [], ...isBuilt(this.storeys.at(floor + 1, beyond)) ? [] : [FLOOR$3 - LEDGE$3.deep - .45, FLOOR$3 - LEDGE$3.deep]];
	}
	/** A narrow slit for archers, in some of the curtain wall's bare stretches. */
	hasSlit(floor, id, i, { beyond, length }) {
		return length > 1.5 && this.storeys.at(floor, beyond) === "solid" && !this.storeys.isInside(id) && this.chance(`slit ${id} ${i}`) < .5 && floor === 1 + Math.floor(this.chance(`slit floor ${id}`) * 2);
	}
	/** Notes that the middle of a wall is taken, to some width. */
	takeWall({ at, length }, width, low, high) {
		const [[fx, fy], [tx, ty]] = [at((length - width) / 2, 0, 0), at((length + width) / 2, 0, 0)];
		this.onWalls.push({
			from: [fx, fy],
			to: [tx, ty],
			low,
			high
		});
	}
	/** What grows on an outside wall: grass along its foot and on its ledge, and ivy that hangs or climbs. */
	plantsOnWall(maker, frame, floor, { id, sides }, i, hasHole, isWay) {
		const { length, beyond, from, to } = sides[i];
		if (length < .99 || this.along.isTaken(floor, from, to) || this.along.isTaken(floor + 1, from, to) || !this.storeys.isInside(id) && wallCoveredTo(this.plan, from, to) > (floor - 1) * FLOOR$3) return;
		if (floor === 1 && isUnderEntrance(this.plan, ...frame.at(length / 2, .4, 0).slice(0, 2), 0)) return;
		const roll = (what) => this.chance(`${what} ${floor} ${id} ${i}`);
		if (!isBuilt(this.storeys.at(floor + 1, beyond)) && roll("ledge") < .2) {
			const along = .25 + roll("ledge along") * (length - .5);
			growTuft(maker, roll("ledge plant") < .55 ? "grass" : roll("ledge plant") < .8 ? "shrub" : "flowers", frame.at(along, HALF_WALL + .01, FLOOR$3 - .01), .28 + .34 * roll("ledge size"), roll("ledge turn"));
			if (roll("hanging") < .35 && !hasHole) {
				const [wide, high] = [Math.min(length * .8, 1), .9 + .6 * roll("hanging long")];
				if (!plantOf(this.plan.recipe.house)) hangIvy(maker, frame, length / 2, HALF_WALL + LEDGE$3.proud + .015, FLOOR$3 + .02, wide, high, roll("hanging"));
				this.takeWall(frame, wide, floor * FLOOR$3 - high, floor * FLOOR$3);
			}
		}
		if (floor > 1 || this.storeys.isOverChannel(id) || isRoom(this.storeys.at(1, id)) && this.storeys.isInside(id) && roll("court") > .35) return;
		if (!hasHole && length > 1.5 && roll("climbing") < .14) {
			const high = 1.5 + 1.1 * roll("climbing high");
			this.takeWall(frame, 1.5, 0, high);
		} else if (!hasHole && length > 1.5 && roll("roses") < (entrancesOf(this.plan)[0].kind === "porch" ? .3 : .12)) {
			const high = 1 + .7 * roll("roses high");
			this.takeWall(frame, 1.5, 0, high);
		}
		for (let k = 0; k < 3; k++) {
			if (roll(`foot ${k}`) > .42 || isWay || hasHole && k === 1) continue;
			growTuft(maker, roll(`foot plant ${k}`) < .86 ? "grass" : "flowers", frame.at(length * (.2 + .3 * k), HALF_WALL + .05, -.03), .2 + .3 * roll(`foot size ${k}`), roll(`foot turn ${k}`));
		}
	}
	/** How far the ground outside is below the castle's own level at a place, for a porch's steps or in a moat. */
	fallAt([x, y]) {
		const moat = moatOf(this.plan);
		if (!moat) return groundFall(this.plan, x, y);
		const cells = [...this.storeys.cells.values()].filter(({ id }) => this.storeys.isInside(id)).map(({ centre }) => [centre, CELL_REACH]);
		const away = Math.min(...[...cells, ...outerStone(this.plan)].map(([[sx, sy], radius]) => Math.hypot(x - sx, y - sy) - radius));
		return Math.max(groundFall(this.plan, x, y), moatDepth(this.plan, moat, away, x, y));
	}
	/** On a tower without its spire: rubble, and what has grown in it since. Some of its stones lie on the ground outside. */
	brokenTop(maker, id, [x, y], base) {
		const roll = (what) => this.chance(`${what} ${id}`);
		for (let k = 0; k < 7; k++) {
			const [turn, out] = [roll(`rubble ${k}`) * 2 * Math.PI, .2 + .6 * roll(`rubble out ${k}`)];
			const at = [x + Exact.cos(turn) * out, y + Exact.sin(turn) * out];
			if (k < 4) fallenStone(maker, at, base + .01, .2 + .16 * roll(`rubble size ${k}`), turn * 3, (roll(`rubble tip ${k}`) - .5) * .9);
			else growTuft(maker, k === 4 ? "shrub" : "grass", [...at, base], k === 4 ? .8 : .4, roll(`rubble plant ${k}`));
		}
		for (const [i, { beyond, from, to }] of this.storeys.cells.get(id).sides.entries()) {
			if (this.storeys.isInside(beyond)) continue;
			const { at, length } = frameOf$1(to, from, 0);
			for (let k = 0; k < 3; k++) {
				const own = (what) => roll(`fallen ${what} ${i} ${k}`);
				if (own("there") > .65) continue;
				const [fx, fy] = at(length * own("along"), .4 + 1.6 * own("out") ** 2, 0);
				if (entrancesOf(this.plan).some(({ kind, at: [gx, gy] }) => Math.hypot(fx - gx, fy - gy) < (kind === "plain" ? 3 : 6))) continue;
				if (this.storeys.isOverChannel(this.storeys.cellAt(fx, fy))) continue;
				if (this.fallAt([fx, fy]) > .02) continue;
				fallenStone(this.outsideMaker([fx, fy]), [fx, fy], -.05, .22 + .3 * own("size"), own("turn") * Math.PI, (own("tip") - .5) * .9);
			}
		}
	}
	/** A moulded ledge along the top of an outside wall that goes no higher. */
	ledge(maker, frame, floor, { beyond, length }, mitres) {
		if (isBuilt(this.storeys.at(floor + 1, beyond))) return;
		const out = HALF_WALL + LEDGE$3.proud;
		bar(maker, "Carved stone", frame, [mitres[0] * out, length - mitres[1] * out], [0, out], [FLOOR$3 - LEDGE$3.deep, FLOOR$3], { under: true });
	}
	/** The shafts and piers at a cell's corners. They cover the ends of walls that meet there, and carry the vault. */
	piers(maker, { cell, sides, centre }, floor, stands, walls, { indoors, isVaulted, isTopStorey, floorsHigh, isStair, grand, drop }) {
		const n = sides.length;
		const base = (floor - 1) * FLOOR$3;
		const isTrueCorner = (p) => cell.outline.some((q) => pointKey(q) === pointKey(p));
		sides.forEach(({ from: at, to: after }, i) => {
			const before = (i + n - 1) % n;
			const corner = cornerOf(sides[before].from, at, after);
			const angle = corner.to - corner.from;
			const [last, next] = [stands[before].kind, stands[i].kind];
			const ways = [...walls.get(pointKey(at)) ?? []];
			const bothWalled = last === "wall" && next === "wall";
			const coversEnds = hasPier(ways) && (bothWalled ? angle > Math.PI + .1 : true);
			if (indoors) {
				if (isVaulted && !isStair && (isTrueCorner(at) || !bothWalled)) {
					if (!this.isWideHall(cell.id, floor)) {
						const room = this.storeys.at(floor, cell.id);
						const reach = grand ? abacusReach(ways.length === 0 ? FREE_PILLAR : WALL_PILLAR) : (ways.length === 0 ? COLUMN : PIER) + CAPITAL_FLARE;
						const head = isTopStorey ? this.headAt(room, floor, at, floorsHigh) : void 0;
						if (grand) this.compoundPillar(maker, corner, {
							cell,
							sides,
							centre
						}, floor, grand, {
							isFree: ways.length === 0,
							isTopStorey,
							floorsHigh,
							i,
							before,
							last,
							next,
							drop,
							head
						});
						else pier(maker, "Carved stone", corner, base, this.shaftProfile(ways.length === 0 ? COLUMN : PIER, isTopStorey, floorsHigh, drop, head));
						if (head) this.heads.push({
							room: room.id,
							floor,
							at,
							reach,
							abacus: base + head.abacus,
							springer: base + head.springer,
							...head.stilt !== void 0 && { stilt: base + head.stilt },
							vaultReach: this.reachAt(room, floor, at)
						});
						const { springing, crown } = vaultHeights(floorsHigh);
						if (isTopStorey && (!isTrueCorner(at) || (floor < 1 || drop > 0) && ways.length > 0)) pier(maker, "Carved stone", corner, base, ways.length > 0 ? [[HALF_WALL, springing], [HALF_WALL, crown]] : [[COLUMN, head?.springer ?? springing], [COLUMN, springing + .3]]);
					} else if (ways.length > 0 && grand && this.wideResponds(grand).wall.has(pointKey(at))) {
						const { springing } = this.wideResponds(grand);
						const own = wideHead(springing - base);
						const head = isTopStorey ? own.abacus : void 0;
						compoundPier(maker, corner, WALL_PILLAR, {
							base,
							hasFoot: floor === grand.floor,
							head,
							springer: isTopStorey ? own.springer : void 0,
							drop
						}, shaftsIn(corner, WIDE_SHAFTS, own.abacus), shaftStyleOf(grand, this.chance));
						if (isTopStorey) this.heads.push({
							room: grand.id,
							floor,
							at,
							reach: abacusReach(WALL_PILLAR),
							abacus: base + own.abacus,
							springer: base + own.springer
						});
					} else if (ways.length > 0) pier(maker, "Carved stone", corner, base, plainPier(PIER, -drop, FLOOR$3));
				} else if (coversEnds) pier(maker, "Carved stone", corner, base, plainPier(PIER, -drop, FLOOR$3));
				return;
			}
			if (coversEnds) {
				const isTop = !this.wallsGoOn(floor + 1, at) && !isBuilt(this.storeys.at(floor + 1, cell.id));
				const isHanging = floor > 1 && !hasPier([...this.wallsBelow.get(pointKey(at)) ?? []]);
				pier(maker, "Carved stone", corner, base, [...isHanging ? [[0, 0]] : [], ...plainPier(PIER, floor === 1 ? -this.wallFootAt(at) : 0, FLOOR$3, isTop)]);
			} else if (last !== "wall" && next !== "wall" && (last !== "clear" || next !== "clear") && (last === "clear" || next === "clear" || angle > Math.PI + .1)) {
				const isLow = (kind) => kind !== "clear" && kind !== "wall";
				const [px, py] = [[sides[before], last], [sides[i], next]].reduce(([x, y], [side, kind]) => {
					if (!isLow(kind)) return [x, y];
					const [dx, dy] = [side.to[0] - side.from[0], side.to[1] - side.from[1]];
					const long = Math.hypot(dx, dy);
					return [x - dy / long * .11, y + dx / long * .11];
				}, [at[0], at[1]]);
				const posts = this.posts ??= /* @__PURE__ */ new Set();
				const name = [
					floor,
					Math.round(px * 50),
					Math.round(py * 50)
				].join();
				if (!posts.has(name)) pier(maker, "Carved stone", {
					at: [px, py],
					from: 0,
					to: 2 * Math.PI
				}, base, plainPier(.105, 0, .7, true));
				posts.add(name);
			}
		});
	}
	wallsBelow = /* @__PURE__ */ new Map();
	nextWalls;
	wallsGoOn(floor, at) {
		if (this.nextWalls?.floor !== floor) this.nextWalls = {
			floor,
			walls: wallsAt(this.storeys, floor)
		};
		return this.nextWalls.walls.has(pointKey(at));
	}
	/**
	* One storey of a compound pillar at a corner of a grand room's cell: a shaft under the rib from the corner to the
	* cell's middle, and half a shaft under each arch over an open edge, whose other half the cell beyond draws.
	*/
	compoundPillar(maker, corner, { cell, sides, centre }, floor, room, { isFree, isTopStorey, floorsHigh, i, before, last, next, drop, head }) {
		const { at, from, to } = corner;
		const { springing } = vaultHeights(floorsHigh);
		const top = head?.abacus ?? springing;
		const shafts = [];
		const { foot } = vaultCorners(cell.outline, centre, floorsHigh).find((one) => pointKey(one.at) === pointKey(at)) ?? { foot: 1e400 };
		let rib = Exact.atan2(centre[1] - at[1], centre[0] - at[0]);
		while (rib < from) rib += 2 * Math.PI;
		if (Math.abs(foot - springing) < 1e-6 && rib > from + .05 && rib < to - .05) shafts.push({
			angle: rib,
			top,
			part: "whole"
		});
		if (next === "clear" && this.storeys.at(floor, sides[i].beyond) === room) shafts.push({
			angle: from,
			top,
			part: "after"
		});
		if (last === "clear" && this.storeys.at(floor, sides[before].beyond) === room) shafts.push({
			angle: to,
			top,
			part: "before"
		});
		const storey = {
			base: (floor - 1) * FLOOR$3,
			hasFoot: floor === room.floor,
			head: isTopStorey ? top : void 0,
			springer: isTopStorey ? head?.springer : void 0,
			stilt: isTopStorey ? head?.stilt : void 0,
			drop
		};
		compoundPier(maker, corner, isFree ? FREE_PILLAR : WALL_PILLAR, storey, shafts, shaftStyleOf(room, this.chance));
	}
	/** The room first in line to be the chapel (`chapel.ts`), for its glass. */
	chapel;
	responds = /* @__PURE__ */ new Map();
	/** Where a wide hall's compound pillars stand against its walls, and how high their capitals are. */
	wideResponds(room) {
		let known = this.responds.get(room.id);
		if (!known) {
			known = {
				wall: new Set(hallPillars(this.plan, this.storeys, room).wall.map(pointKey)),
				springing: shapeOfHall(this.plan, this.storeys, room).springing
			};
			this.responds.set(room.id, known);
		}
		return known;
	}
	/** One storey of a shaft that runs from the room's floor to where the ribs spring in its top storey. */
	shaftProfile(radius, isTopStorey, floorsHigh, drop, head) {
		const top = head?.abacus ?? vaultHeights(floorsHigh).springing;
		const whole = shaft(radius, 0, isTopStorey ? top : FLOOR$3);
		const [foot, capital] = [whole.slice(0, 3), whole.slice(3, -1)];
		const springer = head ? overAbacus(head, radius + CAPITAL_FLARE - .01, radius) : [];
		return [...floorsHigh === 1 ? foot.map(([r, z]) => [r, z - drop]) : [[radius, 0]], ...isTopStorey ? [...capital, ...springer] : [[radius, FLOOR$3]]];
	}
	reaches = /* @__PURE__ */ new Map();
	/**
	* How far a column's abacus reaches at a corner of a room's cells, for its vault to start at the rim (#303): as far
	* as the column drawn there reaches (`piers`), or 0 where none is, or where the corner is beside an octagon, whose
	* vaults meet as #82 has them, or on a light well, whose shaft is cut through its vault where that vault always was,
	* or against a wall under a vault only a storey high, or in a room with a stair, where what is up by the vault is the stair's and the clock's.
	*/
	reachAt(room, floor, at) {
		const key = `${room.id} ${floor} ${pointKey(at)}`;
		let reach = this.reaches.get(key);
		if (reach === void 0) {
			reach = 0;
			const round = room.cells.map((id) => this.storeys.cells.get(id)).filter(({ sides }) => sides.some(({ from }) => pointKey(from) === pointKey(at)));
			const isPlain = round.every(({ cell, centre }) => {
				if (cell.shape === "octagon") return false;
				const i = cell.outline.findIndex((p) => pointKey(p) === pointKey(at));
				if (i < 0) return false;
				const n = cell.outline.length;
				return [cell.outline[(i + n - 1) % n], cell.outline[(i + 1) % n]].every((other) => Math.abs((other[0] - at[0]) * (centre[1] - at[1]) - (other[1] - at[1]) * (centre[0] - at[0])) > 1e-6);
			});
			const isOnWell = floor === 0 && round.some(({ id }) => this.wells.has(id));
			if (isPlain && !isOnWell && round.length > 0 && !this.isWideHall(round[0].id, floor) && room.kind !== "stairTower" && room.kind !== "straightStair" && room.kind !== "stairwell") {
				if (this.reachWalls?.floor !== floor) this.reachWalls = {
					floor,
					walls: wallsAt(this.storeys, floor)
				};
				const isFree = (this.reachWalls.walls.get(pointKey(at)) ?? /* @__PURE__ */ new Set()).size === 0;
				const isLow = floor - room.floor + 1 === 1;
				if (isFree || !isLow) reach = hasCompoundPillars(room) ? abacusReach(isFree ? FREE_PILLAR : WALL_PILLAR) : (isFree ? COLUMN : PIER) + CAPITAL_FLARE;
			}
			this.reaches.set(key, reach);
		}
		return reach;
	}
	reachWalls;
	/** The heads of the columns drawn so far, for tests. */
	heads = [];
	headsAt = /* @__PURE__ */ new Map();
	/** The head of a column at a corner of a room's cells, under the feet of all the ribs over it from all of them (heads.ts). */
	headAt(room, floor, at, floorsHigh) {
		const key = `${room.id} ${floor} ${pointKey(at)}`;
		let head = this.headsAt.get(key);
		if (!head) {
			head = headUnder(room.cells.flatMap((id) => {
				const { cell, sides, centre } = this.storeys.cells.get(id);
				if (!sides.some(({ from }) => pointKey(from) === pointKey(at))) return [];
				const isOpen = openEdges(cell.outline, sides, (beyond) => this.storeys.at(floor, beyond) === room);
				return ribFeetAt(cell.outline, centre, floorsHigh, isOpen, at);
			}), vaultHeights(floorsHigh).springing);
			this.headsAt.set(key, head);
		}
		return head;
	}
	floorAndCeiling(maker, { id, cell, sides, centre }, floor, room, isVaulted, isTopStorey) {
		const base = (floor - 1) * FLOOR$3;
		if (floor === room.floor) {
			if (room.kind === "courtyard") {
				if (!isPaved(this.storeys, id)) return;
				const well = this.wells.get(id);
				if (!well) maker.level("Flagstone floor", centre, cell.outline, base + .01);
				else for (const piece of cutOut(cell.outline, [well.cut])) maker.face("Flagstone floor", piece.map(([x, y]) => [
					x,
					y,
					base + .01
				]));
				return;
			}
			const sunk = room.floor === 1 ? this.storeys.sunken.get(id) : void 0;
			if (!sunk?.steps) {
				const [made, height] = [this.floorOf(room), base + (room.openToSky ? .01 : 0) - (sunk?.depth ?? 0)];
				if (made === "Slab floor") laySlabs(maker, centre, cell.outline, height);
				else maker.level(made, centre, cell.outline, height);
			}
		}
		if (room.openToSky || !isTopStorey) return;
		const over = this.vaultOver(room, floor, cell.id);
		if (over) undersideOf(maker, over, centre, cell.outline);
		else if (isVaulted) {
			const floorsHigh = floor - room.floor + 1;
			const isOpen = openEdges(cell.outline, sides, (beyond) => this.storeys.at(floor, beyond) === room);
			const well = floor === 0 ? this.wells.get(id) : void 0;
			const into = well ? new MeshMaker() : maker;
			const isStair = room.kind === "stairTower" || room.kind === "straightStair";
			vault(into, cell.outline, centre, base, isStair ? 1 : floorsHigh, isOpen, isStair ? void 0 : (at) => this.reachAt(room, floor, at));
			if (well) maker.addOutside(into.finish(), [well.cut]);
		} else {
			const way = this.chance(`beams ${room.id}`) < .5 ? [Math.SQRT1_2, Math.SQRT1_2] : [-Math.SQRT1_2, Math.SQRT1_2];
			timberCeiling(maker, cell.outline, centre, base + TIMBER_CEILING, way);
		}
	}
	buildRoof(maker, { cell, centre }, roof) {
		if (roof.kind === "pitched") {
			pitchedRoof(maker, this.storeys, roof);
			return;
		}
		const base = (roof.floor - 1) * FLOOR$3;
		maker.level("Flagstone floor", centre, cell.outline, base + .01);
		if (roof.kind === "broken") {
			this.brokenTop(maker, cell.id, centre, base);
			return;
		}
		const { height, inset, hasPinnacles } = spireShape(cell.id, cell.id === this.plan.crown.cell, this.chance);
		spire(maker, cell.outline, centre, base, height, inset);
		if (hasPinnacles) cell.outline.forEach((at) => pinnacle(maker, at, base, PINNACLE.size));
	}
	/** Under a walk, or a room, with nothing built below it: round arches along its sides, and the underside of its deck. */
	underBridge(maker, { cell, sides, centre }, floor) {
		const { storeys } = this;
		const base = (floor - 1) * FLOOR$3;
		maker.level("Carved stone", centre, cell.outline, base + FLOOR$3 - .12, true);
		for (const side of sides) {
			if (isBuilt(storeys.at(floor, side.beyond)) || this.undersides.has(`${floor} ${side.beyond}`)) continue;
			const width = side.length - 2 * PIER;
			const hole = side.length < .9 ? void 0 : {
				width,
				springing: FLOOR$3 - .22 - width / 2,
				top: FLOOR$3 - .22,
				sill: 0
			};
			const over = storeys.at(floor + 1, side.beyond);
			const isShared = isRoom(over) && over.floor === floor + 1 && !isLanding(this.plan, floor + 1, side.beyond) && !isTimber(this.drawnBridges, floor + 1, side.beyond);
			this.spandrel(maker, frameOf$1(side.from, side.to, base), hole, HALF_WALL);
			if (!isShared) this.spandrel(maker, frameOf$1(side.to, side.from, base), hole, 0);
			if (isBuilt(storeys.at(floor + 1, cell.id)) && !isBuilt(over) && !isShared) {
				const { at } = frameOf$1(side.from, side.to, base);
				maker.face("Carved stone", [
					at(0, 0, FLOOR$3),
					at(side.length, 0, FLOOR$3),
					at(side.length, -HALF_WALL, FLOOR$3),
					at(0, -HALF_WALL, FLOOR$3)
				]);
			}
		}
	}
	/** The stone over a bridge's arch, with nothing below where the arch springs. */
	spandrel(maker, frame, hole, into) {
		if (!hole) {
			panel(maker, "Ashlar wall", frame, 0, frame.length, into, FLOOR$3 - .5, FLOOR$3);
			return;
		}
		const side = (frame.length - hole.width) / 2;
		panel(maker, "Ashlar wall", frame, 0, side, into, hole.springing - .25, FLOOR$3);
		panel(maker, "Ashlar wall", frame, frame.length - side, frame.length, into, hole.springing - .25, FLOOR$3);
		halfWall(maker, frame, {
			material: "Ashlar wall",
			mitres: [0, 0],
			hole: {
				...hole,
				sill: hole.springing
			},
			surround: false,
			thickness: into,
			onlyOver: true
		});
	}
	/** The wide vault over a hall's top storey, if it has one. */
	vaultOver(room, floor, cell) {
		return isWideHall(this.plan, room) ? this.undersides.get(`${floor} ${cell}`) : void 0;
	}
	/** Whether the arches of a wide vault come down over a wall, so that nothing can hang on it. */
	isUnderLowVault(floor, cell, i) {
		const room = this.storeys.at(floor, cell);
		const over = isRoom(room) ? this.vaultOver(room, floor, cell) : void 0;
		if (!over) return false;
		const { from, to, length } = this.storeys.cells.get(cell).sides[i];
		const { at } = frameOf$1(from, to, 0);
		return [
			.15,
			.5,
			.85
		].some((share) => {
			const [x, y] = at(length * share, HALF_WALL + .05, 0);
			return heightOver(over, [x, y]) < (floor - 1) * FLOOR$3 + 1.6;
		});
	}
	isWideHall(cell, floor) {
		const room = this.storeys.at(floor, cell);
		return isRoom(room) && isWideHall(this.plan, room);
	}
	/** The same for a wall's piers, which over a gorge end where the vault under them begins. */
	wallFootAt([x, y]) {
		const { channel } = this.plan;
		if (this.storeys.isOverRoom([x, y])) return OVER_ROOM;
		if (channel?.lowest !== 1) return FOOTING$1;
		return [
			[1, 1],
			[1, -1],
			[-1, 1],
			[-1, -1]
		].every(([s, t]) => this.storeys.isOverChannel(this.storeys.cellAt(x + s * .1, y + t * .1))) ? 0 : FOOTING$1;
	}
	/** Paving on the way to each gate. */
	pave({ cell, centre }) {
		if (isPaved(this.storeys, cell.id)) this.outsideMaker(centre).level("Flagstone floor", centre, cell.outline, .01);
	}
	/** Where the sky's light comes into each room: its windows, and its ways out into the open. */
	daylight() {
		const sources = /* @__PURE__ */ new Map();
		const add = (room, side, foot, top, width, open = .85) => {
			const { at } = frameOf$1(side.from, side.to, 0);
			const [middle, inside] = [at(side.length / 2, 0, (foot + top) / 2), at(side.length / 2, 1, (foot + top) / 2)];
			if (!sources.has(room)) sources.set(room, []);
			sources.get(room).push({
				at: middle,
				inward: [inside[0] - middle[0], inside[1] - middle[1]],
				area: width * (top - foot) * open
			});
		};
		for (const { room, cell, side, foot, top, width, isCurtained, isClear } of this.windows) add(room, this.storeys.cells.get(cell).sides[side], foot, top, width, isCurtained ? ASLEEP.letsIn : isClear ? SPIRAL_WINDOWS.letsIn : void 0);
		for (const { floor, between: [one, other] } of this.plan.openings) for (const [inside, outside] of [[one, other], [other, one]]) {
			const [room, open] = [this.storeys.at(floor, inside), this.storeys.at(floor, outside)];
			if (!isIndoors(room) || isBuilt(open)) continue;
			const side = this.storeys.cells.get(inside).sides.find(({ beyond, length }) => beyond === outside && length > .99);
			const { width, top } = wayThrough("doorway", side.length);
			add(room.id, side, (floor - 1) * FLOOR$3, (floor - 1) * FLOOR$3 + top, width);
		}
		for (const { floor, between: [one, other], edge, way, kind } of this.storeys.grilles) {
			const room = this.storeys.at(floor, one);
			if (!isIndoors(room) || isBuilt(this.storeys.at(floor, other))) continue;
			const side = this.storeys.cells.get(one).sides.find(({ from }) => pointKey(from) === pointKey(edge[0]));
			const { width, top } = wayThrough(way, side.length);
			add(room.id, side, (floor - 1) * FLOOR$3, (floor - 1) * FLOOR$3 + top, width, openShare({ kind }));
		}
		for (const { well: { room, at, half }, foot } of this.wells.values()) {
			if (!sources.has(room)) sources.set(room, []);
			sources.get(room).push({
				at: [...at, foot],
				inward: [0, 0],
				isOverhead: true,
				area: 4 * half * half * DOWN_A_WELL
			});
		}
		for (const { cell, floor } of this.plan.gates) {
			const gateSide = this.storeys.cells.get(cell).sides.find((side) => this.storeys.isGate(floor, side));
			add(this.storeys.at(floor, cell).id, gateSide, (floor - 1) * FLOOR$3, (floor - 1) * FLOOR$3 + 1.7, 1.24);
		}
		return sources;
	}
	/** The ways from room to room indoors, for light to spill through. */
	waysBetweenRooms() {
		const barred = this.storeys.grilles.map(({ way, ...grille }) => ({
			...grille,
			kind: way,
			open: openShare(grille)
		}));
		return [...this.plan.openings.map((opening) => ({
			...opening,
			open: .85
		})), ...barred].flatMap(({ floor, kind, open, between: [one, other], edge: [p, q] }) => {
			const [a, b] = [this.storeys.at(floor, one), this.storeys.at(floor, other)];
			if (kind === "open" || !isIndoors(a) || !isIndoors(b)) return [];
			const [size, base] = [Math.hypot(q[0] - p[0], q[1] - p[1]), (floor - 1) * FLOOR$3];
			const { width, top } = wayThrough(kind, size);
			const middle = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
			const [cx, cy] = this.storeys.cells.get(one).centre;
			const n = [-(q[1] - p[1]) / size, (q[0] - p[0]) / size];
			const isInto = (cx - middle[0]) * n[0] + (cy - middle[1]) * n[1] > 0;
			return [{
				at: [...middle, base + top / 2],
				inward: isInto ? n : [-n[0], -n[1]],
				area: width * top * open,
				rooms: [a.id, b.id]
			}];
		});
	}
};
/** A spiral stair's openings into the room beside it (#213): on so many of a turn's walls, so far over the step, as tall, no nearer the floor above, and too narrow for anybody (`BODY_RADIUS`). */
var middleOf = ({ from, to }) => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
/** Each wall of a spiral stair is in sight from the steps up to so far before it round the turn, and so far past it. */
/** How many ways of choosing a turn's walls are tried, to make it unlike the others. */
var CHOICES = 32;
var SEEN = {
	ahead: 3 * Math.PI / 8 - .02,
	behind: Math.PI / 8 - .01
};
var PEEPS = {
	over: .55,
	tall: .55,
	under: .12,
	width: .2,
	lowest: .1
};
/** A spiral stair's niches (#213): on every wall of a turn that has no window or opening, so far over the step, as tall, no nearer the floor above, and as wide. */
var NICHES = {
	over: .4,
	tall: .75,
	under: .12,
	width: .46,
	lowest: .1
};
/** A spiral stair's windows (#213): how much more of the sky they let in than glass would, having none (with what their splay throws down on the steps); on so many of a turn's floors, so far over the step before the wall, as tall, and within these. */
var SPIRAL_WINDOWS = {
	letsIn: 1.8,
	share: .5,
	over: .5,
	tall: .72,
	lowestFoot: .3,
	highestFoot: 1.18,
	top: 1.92
};
export { NoFloorPlan, Storeys, WALKWAY_REACH, createFloorPlan, dressCastle, landingOf, layOutRoofs, millWallOf, spiralSteps, stairDeck, wayThrough, withOpenWells };
