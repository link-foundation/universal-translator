module ReplayJuliaRandom

const bound = parse(Int, ENV["UT_NATIVE_RANDOM_BOUND"])
const values = parse.(Int, split(ENV["UT_NATIVE_RANDOM_VALUES"], ','))
const cursor = Ref(1)
const progress = open(ENV["UT_NATIVE_RANDOM_PROGRESS"], "a")
const guard = ReentrantLock()

function record(event)
    write(progress, event)
    flush(progress)
end

function draw(range)
    lock(guard) do
        if first(range) != 0 || length(range) != bound
            record("B")
            error("random draw bound differs from fixture")
        end
        if cursor[] > length(values)
            record("E")
            error("random draw after fixture exhaustion")
        end
        record("+")
        value = values[cursor[]]
        cursor[] += 1
        return value
    end
end

# Keep the native program intact except for the verified default random binding.
function bind(expression)
    if expression isa Expr && expression.head == :const && length(expression.args) == 1
        assignment = only(expression.args)
        if assignment isa Expr && assignment.head == :(=) && length(assignment.args) == 2
            name, original = assignment.args
            if name isa Symbol && original === :rand &&
               occursin(r"^ut_random_below[0-9]*_source$", String(name))
                return Expr(:const, Expr(:(=), name, GlobalRef(@__MODULE__, :draw)))
            end
        end
    end
    return expression
end

end

let source = popfirst!(ARGS)
    Base.PROGRAM_FILE = source
    try
        Base.include(ReplayJuliaRandom.bind, Main, source)
    finally
        close(ReplayJuliaRandom.progress)
    end
end
