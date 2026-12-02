function applyToEach(callback: (arg0: number) => number): void {
    const values = [1, 2, 3];
    for (const value of values) {
        console.log(callback(value));
    }
}

applyToEach((value: number) => value * 3);
