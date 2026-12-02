function applyToEach(callback) {
    const values = [1, 2, 3];
    for (const value of values) {
        console.log(callback(value));
    }
}

applyToEach((value) => value * 3);
