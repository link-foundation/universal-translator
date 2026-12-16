# Stream and file operations of the common library for Perl.
use strict;
use warnings;

sub print_line { my ($text) = @_; print "$text\n"; }

sub write_text { my ($text) = @_; print $text; }

sub write_integer { my ($integer) = @_; print $integer; }

sub end_line { print "\n"; }

use Encode ();

my $input_ready;
sub read_line {
    if (!$input_ready) {
        binmode STDIN, ':raw';
        binmode STDOUT, ':raw:encoding(UTF-8)';
        $input_ready = 1;
    }
    my $line = <STDIN>;
    return '' unless defined $line;
    $line =~ s/\r?\n\z//;
    return Encode::decode('UTF-8', $line);
}

sub read_file_bytes {
    my ($path) = @_;
    open my $handle, '<:raw', $path or die "$path: $!";
    local $/;
    my $data = <$handle>;
    close $handle or die "$path: $!";
    return [unpack 'C*', $data];
}

sub write_file_bytes {
    my ($path, $values) = @_;
    die "not a byte" if grep { $_ < 0 || $_ > 255 || int($_) != $_ } @$values;
    open my $handle, '>:raw', $path or die "$path: $!";
    print {$handle} pack('C*', @$values) or die "$path: $!";
    close $handle or die "$path: $!";
}

1;
