/** One part of a piece of shader code that several programs share: the lines between `//<a,b` and `//a,b>` are only in the parts that are named
 *  there, and all other lines are in every part. So what is worked out for the same place on the way is written once, and each program is
 *  small and builds fast. */
export const part = (code: string, name: string): string => {
  const within: boolean[] = [];
  return code.split("\n").filter((line) => {
    const begins = /^\s*\/\/<([\w,]+)$/.exec(line), ends = /^\s*\/\/[\w,]+>$/.test(line);
    if (begins) within.push(begins[1]!.split(",").includes(name));
    else if (ends) within.pop();
    return !begins && !ends && within.every(Boolean);
  }).join("\n");
};
