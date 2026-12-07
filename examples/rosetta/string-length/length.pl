use utf8;
use Encode ();

sub report {
    my ($sample) = @_;
    print length($sample), "\n";
    print length(Encode::encode("UTF-8", $sample)), "\n";
}

report("møøse");
report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢");
report("J̲o̲s̲é̲");
report("");
