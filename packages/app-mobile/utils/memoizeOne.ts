// Remembers the result of the last call, and returns it again while the arguments are the same.
const memoizeOne = <Args extends unknown[], Result>(callback: (...args: Args)=> Result) => {
	let last: { args: Args; result: Result }|null = null;
	return (...args: Args): Result => {
		if (!last || last.args.length !== args.length || last.args.some((arg, i) => arg !== args[i])) {
			last = { args, result: callback(...args) };
		}
		return last.result;
	};
};

export default memoizeOne;
